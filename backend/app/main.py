from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.ai.cache import TenantScopedAICache
from app.api.router import api_router
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import RequestIdMiddleware, register_exception_handlers
from app.middleware.security import (
    PayloadSizeLimitMiddleware,
    RateLimitMiddleware,
    SecurityHeadersMiddleware,
)
from app.repositories.supabase_client import SupabaseDataClient

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


def create_app(settings: Settings | None = None) -> FastAPI:
    active_settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        # One pooled AsyncClient for Supabase and one for Gemini AI per process.
        # Per-request Authorization headers are built from each verified user token.
        db = SupabaseDataClient(active_settings)
        ai_http_client = httpx.AsyncClient(
            follow_redirects=False,
            timeout=httpx.Timeout(
                connect=5.0,
                read=float(active_settings.ai_timeout_seconds),
                write=10.0,
                pool=5.0,
            ),
            limits=httpx.Limits(
                max_connections=20,
                max_keepalive_connections=10,
                keepalive_expiry=30.0,
            ),
        )
        app.state.supabase_client = db
        app.state.ai_http_client = ai_http_client
        app.state.ai_cache = TenantScopedAICache(
            max_entries=active_settings.ai_cache_max_entries,
            ttl_seconds=active_settings.ai_cache_ttl_seconds,
        )
        try:
            yield
        finally:
            await db.aclose()
            await ai_http_client.aclose()

    app = FastAPI(
        title=active_settings.app_name,
        version=active_settings.app_version,
        docs_url="/api/docs" if active_settings.app_env != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    if settings is not None:
        app.dependency_overrides[get_settings] = lambda: active_settings

    # Middleware runs outer-to-inner: RequestId -> SecurityHeaders -> CORS -> RateLimit -> PayloadLimit
    app.add_middleware(PayloadSizeLimitMiddleware, settings=active_settings)
    app.add_middleware(RateLimitMiddleware, settings=active_settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )
    app.add_middleware(SecurityHeadersMiddleware, settings=active_settings)
    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(RequestIdMiddleware)

    register_exception_handlers(app)
    app.include_router(api_router)

    # Serve built frontend assets in single-process production mode when available.
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.middleware("http")
    async def add_static_cache_headers(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        response = await call_next(request)
        if request.url.path.startswith("/assets/"):
            response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
        return response

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str) -> FileResponse:
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")

        index_file = FRONTEND_DIST / "index.html"
        if not index_file.is_file():
            raise HTTPException(
                status_code=404,
                detail="Frontend production build not found. Run 'npm run build' in frontend/.",
            )

        candidate = (FRONTEND_DIST / full_path).resolve()
        dist_root = FRONTEND_DIST.resolve()
        if full_path and candidate.is_file() and dist_root in candidate.parents:
            return FileResponse(candidate)

        return FileResponse(index_file)

    return app


app = create_app()
