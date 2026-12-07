from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import get_optional_user
from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import get_request_id
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.health import HealthPayload
from app.services.health_service import build_health_payload

router = APIRouter(tags=["system"])


@router.get("/health", response_model=ApiSuccess[HealthPayload])
async def get_health(
    request: Request,
    settings: Settings = Depends(get_settings),
    db: SupabaseDataClient = Depends(get_supabase_data_client),
    user: AuthenticatedUser | None = Depends(get_optional_user),
) -> ApiSuccess[HealthPayload]:
    """Liveness is always 200 when the API is running.

    Readiness is reported separately and is degraded/blocked whenever a critical
    integration is missing, unreachable, unverified or misconfigured.
    """
    payload = await build_health_payload(settings=settings, supabase_client=db, user=user)
    return ApiSuccess(
        data=payload,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
