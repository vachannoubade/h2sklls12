from dataclasses import dataclass
from functools import lru_cache
from typing import Any
from uuid import UUID

import jwt
from jwt import InvalidTokenError, PyJWKClient

from app.config.settings import Settings
from app.middleware.error_handlers import AppError

ASYMMETRIC_ALGS = {"ES256", "ES384", "RS256", "RS384", "RS512", "EdDSA"}
SYMMETRIC_ALGS = {"HS256"}


@lru_cache(maxsize=8)
def _get_cached_jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=300, timeout=5)


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: str
    email: str | None
    role: str
    raw_token: str


class SupabaseTokenVerifier:
    """Cryptographically verifies Supabase JWT access tokens.

    Supports modern Supabase asymmetric JWKS verification (ES256/RS256) and
    optional legacy HS256 secret verification when explicitly configured.
    Never accepts unsigned tokens or unverified payloads.
    """

    def __init__(
        self,
        settings: Settings,
        jwks_client: PyJWKClient | None = None,
    ) -> None:
        self._settings = settings
        if jwks_client is not None:
            self._jwks_client: PyJWKClient | None = jwks_client
        elif settings.supabase_effective_jwks_url:
            self._jwks_client = _get_cached_jwks_client(settings.supabase_effective_jwks_url)
        else:
            self._jwks_client = None

    def verify(self, token: str) -> AuthenticatedUser:
        if not token or token.count(".") != 2:
            raise AppError(
                code="INVALID_TOKEN",
                message="Your session token is invalid. Please sign in again.",
                status_code=401,
            )

        try:
            header = jwt.get_unverified_header(token)
        except InvalidTokenError as exc:
            raise AppError(
                code="INVALID_TOKEN",
                message="Your session token could not be read. Please sign in again.",
                status_code=401,
            ) from exc

        alg = str(header.get("alg", ""))
        if not alg or alg.lower() == "none":
            raise AppError(
                code="INVALID_TOKEN",
                message="Unsupported authentication token signature.",
                status_code=401,
            )

        issuer = self._settings.supabase_effective_issuer
        audience = self._settings.supabase_jwt_audience

        if alg in ASYMMETRIC_ALGS:
            if not self._jwks_client or not issuer:
                raise AppError(
                    code="AUTH_NOT_CONFIGURED",
                    message="Authentication verification is not configured on the server.",
                    status_code=503,
                )
            payload = self._verify_asymmetric(token, alg, issuer, audience)
        elif alg in SYMMETRIC_ALGS:
            if not self._settings.has_jwt_secret:
                raise AppError(
                    code="AUTH_NOT_CONFIGURED",
                    message="Authentication verification is not configured on the server.",
                    status_code=503,
                )
            payload = self._verify_hs256(token, issuer, audience)
        else:
            raise AppError(
                code="UNSUPPORTED_TOKEN_ALGORITHM",
                message="Unsupported authentication token algorithm.",
                status_code=401,
            )

        subject = payload.get("sub")
        if not isinstance(subject, str) or not subject.strip():
            raise AppError(
                code="INVALID_TOKEN_CLAIMS",
                message="Authentication token is missing user identity.",
                status_code=401,
            )
        try:
            UUID(subject)
        except ValueError as exc:
            raise AppError(
                code="INVALID_TOKEN_CLAIMS",
                message="Authentication token user identity is malformed.",
                status_code=401,
            ) from exc

        email = payload.get("email")
        role = str(payload.get("role") or "")
        if role != "authenticated":
            raise AppError(
                code="INVALID_TOKEN_ROLE",
                message="This token is not a signed-in user session.",
                status_code=401,
            )
        return AuthenticatedUser(
            user_id=subject,
            email=email if isinstance(email, str) else None,
            role=role,
            raw_token=token,
        )

    def _verify_asymmetric(
        self, token: str, alg: str, issuer: str, audience: str
    ) -> dict[str, Any]:
        if self._jwks_client is None:
            raise AppError(
                code="AUTH_NOT_CONFIGURED",
                message="Authentication verification is not configured on the server.",
                status_code=503,
            )
        try:
            signing_key = self._jwks_client.get_signing_key_from_jwt(token)
            decoded = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience=audience,
                issuer=issuer,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
            return dict(decoded)
        except jwt.ExpiredSignatureError as exc:
            raise AppError(
                code="TOKEN_EXPIRED",
                message="Your session has expired. Please sign in again.",
                status_code=401,
            ) from exc
        except InvalidTokenError as exc:
            raise AppError(
                code="INVALID_TOKEN",
                message="Authentication failed. Please sign in again.",
                status_code=401,
            ) from exc
        except Exception as exc:
            raise AppError(
                code="AUTH_VERIFICATION_UNAVAILABLE",
                message="Unable to verify authentication right now. Please try again.",
                status_code=503,
            ) from exc

    def _verify_hs256(self, token: str, issuer: str, audience: str) -> dict[str, Any]:
        secret = self._settings.supabase_jwt_secret.get_secret_value()
        decode_kwargs: dict[str, Any] = {
            "algorithms": ["HS256"],
            "audience": audience,
            "options": {"require": ["exp", "sub", "aud"]},
        }
        if issuer:
            decode_kwargs["issuer"] = issuer
            decode_kwargs["options"]["require"].append("iss")
        try:
            decoded = jwt.decode(token, secret, **decode_kwargs)
            return dict(decoded)
        except jwt.ExpiredSignatureError as exc:
            raise AppError(
                code="TOKEN_EXPIRED",
                message="Your session has expired. Please sign in again.",
                status_code=401,
            ) from exc
        except InvalidTokenError as exc:
            raise AppError(
                code="INVALID_TOKEN",
                message="Authentication failed. Please sign in again.",
                status_code=401,
            ) from exc
