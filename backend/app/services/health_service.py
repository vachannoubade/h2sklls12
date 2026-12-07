import platform
import time

from app.ai.provider import ConfigurableAIProvider
from app.config.settings import Settings
from app.repositories.supabase_client import SupabaseDataClient
from app.schemas.health import AIHealthStatus, HealthPayload, SupabaseHealthStatus

_START_TIME = time.monotonic()


async def build_health_payload(settings: Settings) -> HealthPayload:
    supabase_client = SupabaseDataClient(settings)
    live_connectivity, schema_ready, supabase_detail = await supabase_client.check_health()

    ai_provider = ConfigurableAIProvider(settings)
    ai_status = ai_provider.status()

    overall_status = "degraded" if live_connectivity == "unreachable" else "ok"

    return HealthPayload(
        status=overall_status,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        stage="final_mvp",
        python_version=platform.python_version(),
        uptime_seconds=round(time.monotonic() - _START_TIME, 2),
        supabase=SupabaseHealthStatus(
            configured=settings.supabase_configured,
            auth_verification_mode=settings.auth_verification_mode,  # type: ignore[arg-type]
            live_connectivity=live_connectivity,  # type: ignore[arg-type]
            schema_ready=schema_ready,
            detail=supabase_detail,
        ),
        ai=AIHealthStatus(
            configured=ai_status.configured,
            provider=ai_status.provider,
            model=ai_status.model,
            mode=ai_status.mode,  # type: ignore[arg-type]
            detail=ai_status.detail,
        ),
    )
