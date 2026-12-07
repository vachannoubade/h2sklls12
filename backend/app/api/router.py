from fastapi import APIRouter

from app.api.auth import router as auth_router
from app.api.businesses import router as businesses_router
from app.api.health import router as health_router
from app.api.products import router as products_router

api_router = APIRouter(prefix="/api")
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(businesses_router)
api_router.include_router(products_router)
