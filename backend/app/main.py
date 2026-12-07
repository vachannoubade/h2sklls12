from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import RequestIdMiddleware, register_exception_handlers
from app.repositories.supabase_client import SupabaseDataClient

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


def create_app(settings: Settings | None = None) -> FastAPI:
    active_settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # One pooled AsyncClient for the process. Per-request Authorization
        # headers are built from each verified user token; no token is stored here.
        db = SupabaseDataClient(active_settings)
        app.state.supabase_client = db
        try:
            yield
        finally:
            await db.aclose()

    app = FastAPI(
        title=active_settings.app_name,
        version=active_settings.app_version,
        docs_url="/api/docs" if active_settings.app_env != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    if settings is not None:
        app.dependency_overrides[get_settings] = lambda: active_settings

    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )

    register_exception_handlers(app)
    app.include_router(api_router)

    # Serve built frontend assets in single-process production mode when available.
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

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
