from __future__ import annotations

import hashlib
import time
from collections import deque
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config.settings import Settings
from app.middleware.error_handlers import get_request_id
from app.schemas.common import ApiError, ErrorDetail, ResponseMeta

_MAX_TRACKED_BUCKETS = 4096
_PUBLIC_MAX_BODY_BYTES = 65_536


def _extract_client_key(request: Request) -> str:
    """Derive a privacy-preserving rate-limit key without persisting raw client IPs.

    Uses the rightmost proxy-appended X-Forwarded-For hop combined with the direct
    peer host so spoofed leftmost X-Forwarded-For headers cannot bypass rate limits.
    """
    xff_parts = [p.strip() for p in request.headers.get("X-Forwarded-For", "").split(",") if p.strip()]
    peer_host = request.client.host if request.client else "unknown"
    effective_host = f"{peer_host}:{xff_parts[-1]}" if xff_parts else peer_host
    # Incorporate a short hash of the bearer token (when present) so distinct signed-in
    # users sharing a corporate/college NAT IP receive independent buckets.
    auth = request.headers.get("Authorization", "")
    auth_digest = (
        hashlib.sha256(auth[7:].encode("utf-8")).hexdigest()[:12]
        if auth.lower().startswith("bearer ") and len(auth) > 20
        else "anon"
    )
    raw = f"{effective_host}:{auth_digest}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach defensive HTTP security headers on every response."""

    def __init__(self, app: Any, settings: Settings) -> None:
        super().__init__(app)
        self._is_production = settings.app_env.strip().lower() == "production"
        supabase_origin = settings.supabase_base_url or ""
        connect_sources = "'self'"
        if supabase_origin:
            connect_sources = f"'self' {supabase_origin}"
        self._csp = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; "
            "font-src 'self' data:; "
            f"connect-src {connect_sources}; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'"
        )

    async def dispatch(self, request: Request, call_next: Any) -> Any:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=(), payment=()",
        )
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("Content-Security-Policy", self._csp)
        if self._is_production:
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response


class PayloadSizeLimitMiddleware(BaseHTTPMiddleware):
    """Reject oversized HTTP request payloads before JSON parsing."""

    def __init__(self, app: Any, settings: Settings) -> None:
        super().__init__(app)
        self._max_bytes = settings.max_request_body_bytes

    async def dispatch(self, request: Request, call_next: Any) -> Any:
        if request.method in ("POST", "PUT", "PATCH"):
            limit = (
                min(self._max_bytes, _PUBLIC_MAX_BODY_BYTES)
                if request.url.path.startswith("/api/public/")
                else self._max_bytes
            )
            content_length = request.headers.get("content-length")
            if content_length is not None:
                try:
                    declared = int(content_length)
                except ValueError:
                    return self._reject_invalid_length(request)
                if declared > limit:
                    return self._reject_too_large(request, limit)

            # Also inspect actual buffered body to guard against chunked transfers.
            body = await request.body()
            if len(body) > limit:
                return self._reject_too_large(request, limit)

        return await call_next(request)

    @staticmethod
    def _reject_too_large(request: Request, limit: int) -> JSONResponse:
        payload = ApiError(
            error=ErrorDetail(
                code="PAYLOAD_TOO_LARGE",
                message=f"Request payload exceeds the maximum allowed size of {limit} bytes.",
            ),
            meta=ResponseMeta(request_id=get_request_id(request)),
        )
        return JSONResponse(status_code=413, content=payload.model_dump())

    @staticmethod
    def _reject_invalid_length(request: Request) -> JSONResponse:
        payload = ApiError(
            error=ErrorDetail(
                code="INVALID_CONTENT_LENGTH",
                message="Invalid Content-Length header.",
            ),
            meta=ResponseMeta(request_id=get_request_id(request)),
        )
        return JSONResponse(status_code=400, content=payload.model_dump())


class SlidingWindowRateLimiter:
    """Bounded in-memory sliding-window rate limiter (zero external services)."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = {}

    def check(self, bucket_key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds

        if len(self._buckets) >= _MAX_TRACKED_BUCKETS and bucket_key not in self._buckets:
            self._evict_stale(now)

        dq = self._buckets.get(bucket_key)
        if dq is None:
            dq = deque()
            self._buckets[bucket_key] = dq

        while dq and dq[0] <= cutoff:
            dq.popleft()

        if len(dq) >= limit:
            retry_after = max(1, int(dq[0] + window_seconds - now) + 1)
            return False, retry_after

        dq.append(now)
        return True, 0

    def _evict_stale(self, now: float) -> None:
        stale_keys = [k for k, v in self._buckets.items() if not v or (now - v[-1]) > 3600]
        for k in stale_keys:
            self._buckets.pop(k, None)
        if len(self._buckets) >= _MAX_TRACKED_BUCKETS:
            # Drop oldest quarter if still full under synthetic flood.
            for k in list(self._buckets.keys())[: _MAX_TRACKED_BUCKETS // 4]:
                self._buckets.pop(k, None)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Route-tiered sliding-window rate limiting protecting AI quota and public routes."""

    def __init__(self, app: Any, settings: Settings) -> None:
        super().__init__(app)
        self._settings = settings
        self._limiter = SlidingWindowRateLimiter()

    async def dispatch(self, request: Request, call_next: Any) -> Any:
        if not self._settings.rate_limit_enabled:
            return await call_next(request)

        path = request.url.path
        if not path.startswith("/api/") or request.method == "OPTIONS":
            return await call_next(request)

        tier, limit, window = self._classify_route(path, request.method)
        client_key = _extract_client_key(request)
        bucket_key = f"{tier}:{client_key}"
        allowed, retry_after = self._limiter.check(bucket_key, limit=limit, window_seconds=window)

        if not allowed:
            payload = ApiError(
                error=ErrorDetail(
                    code="RATE_LIMITED",
                    message=(
                        "Too many requests in a short window. "
                        f"Please retry after {retry_after} second(s)."
                    ),
                ),
                meta=ResponseMeta(request_id=get_request_id(request)),
            )
            return JSONResponse(
                status_code=429,
                content=payload.model_dump(),
                headers={"Retry-After": str(retry_after)},
            )

        return await call_next(request)

    def _classify_route(self, path: str, method: str) -> tuple[str, int, int]:
        if path == "/api/public/demo/preview-content" and method == "POST":
            return ("public_demo_ai", self._settings.rate_limit_public_demo_ai_per_hour, 3600)
        if path.startswith("/api/public/promo/") and path.endswith("/events") and method == "POST":
            return ("public_track", self._settings.rate_limit_public_track_per_min, 60)
        if method == "POST" and (
            path.endswith("/generate") or path.endswith("/ai-recommendations")
        ):
            return ("ai_gen", self._settings.rate_limit_ai_per_min, 60)
        return ("general", self._settings.rate_limit_general_per_min, 60)
