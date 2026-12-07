from fastapi import APIRouter

from app.api.analytics import router as analytics_router
from app.api.auth import router as auth_router
from app.api.businesses import router as businesses_router
from app.api.demo import router as demo_router
from app.api.health import router as health_router
from app.api.marketing import router as marketing_router
from app.api.offers import router as offers_router
from app.api.products import router as products_router
from app.api.public import router as public_router
from app.api.tracking import router as tracking_router

api_router = APIRouter(prefix="/api")
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(businesses_router)
api_router.include_router(products_router)
api_router.include_router(marketing_router)
api_router.include_router(offers_router)
api_router.include_router(analytics_router)
api_router.include_router(tracking_router)
api_router.include_router(public_router)
api_router.include_router(demo_router)
