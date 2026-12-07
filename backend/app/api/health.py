from fastapi import APIRouter, Depends, Request

from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import get_request_id
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.health import HealthPayload
from app.services.health_service import build_health_payload

router = APIRouter(tags=["system"])


@router.get("/health", response_model=ApiSuccess[HealthPayload])
async def get_health(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> ApiSuccess[HealthPayload]:
    payload = await build_health_payload(settings)
    return ApiSuccess(
        data=payload,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
