import platform
import time

from app.ai.provider import ConfigurableAIProvider
from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.repositories.supabase_client import SupabaseDataClient
from app.schemas.health import AIHealthStatus, HealthPayload, SupabaseHealthStatus

_START_TIME = time.monotonic()


def _derive_readiness(
    supabase: SupabaseHealthStatus,
    ai: AIHealthStatus,
) -> tuple[str, list[str]]:
    blocked_reasons: list[str] = []
    degraded_reasons: list[str] = []

    if not supabase.configured:
        blocked_reasons.append("Supabase is not configured.")
    elif supabase.live_connectivity != "connected":
        blocked_reasons.append(f"Supabase connectivity is {supabase.live_connectivity}.")
    elif supabase.schema_ready is not True:
        blocked_reasons.append(f"Supabase schema is {supabase.schema_status}.")
    elif supabase.authenticated_crud == "failed":
        blocked_reasons.append("Authenticated database access failed.")
    elif supabase.authenticated_crud != "verified":
        degraded_reasons.append(
            "Schema is reachable, but authenticated CRUD is not verified for this request."
        )

    if not ai.configured:
        degraded_reasons.append("Gemini is not configured; deterministic fallback is active.")
    elif ai.mode != "live_verified":
        degraded_reasons.append(
            "Gemini credentials are configured, but no live generation has been verified "
            "yet in this runtime."
        )

    if blocked_reasons:
        return "blocked", blocked_reasons + degraded_reasons
    if degraded_reasons:
        return "degraded", degraded_reasons
    return "ready", []


async def build_health_payload(
    settings: Settings,
    supabase_client: SupabaseDataClient,
    user: AuthenticatedUser | None = None,
) -> HealthPayload:
    probe = await supabase_client.check_health(user=user)

    ai_provider = ConfigurableAIProvider(settings)
    ai_status = ai_provider.status()

    # Do not expose internal security configuration or runtime version on public unauthenticated calls.
    is_authenticated = user is not None
    exposed_auth_mode = settings.auth_verification_mode if is_authenticated else "redacted"
    exposed_python_version = platform.python_version() if is_authenticated else None
    exposed_env = (
        settings.app_env
        if is_authenticated
        else ("production" if settings.app_env.strip().lower() == "production" else "non_production")
    )

    supabase = SupabaseHealthStatus(
        configured=settings.supabase_configured,
        auth_verification_mode=exposed_auth_mode,  # type: ignore[arg-type]
        live_connectivity=probe.connectivity,  # type: ignore[arg-type]
        schema_status=probe.schema_status,  # type: ignore[arg-type]
        schema_ready=probe.schema_ready,
        schema_version=probe.schema_version,
        authenticated_crud=probe.authenticated_crud,  # type: ignore[arg-type]
        detail=probe.detail,
    )
    ai = AIHealthStatus(
        configured=ai_status.configured,
        provider=ai_status.provider,
        model=ai_status.model,
        mode=ai_status.mode,  # type: ignore[arg-type]
        detail=ai_status.detail,
    )
    readiness, reasons = _derive_readiness(supabase, ai)

    return HealthPayload(
        status="ok",
        readiness=readiness,  # type: ignore[arg-type]
        readiness_reasons=reasons,
        service=settings.app_name,
        version=settings.app_version,
        environment=exposed_env,
        stage="competition_hardening",
        python_version=exposed_python_version,
        uptime_seconds=round(time.monotonic() - _START_TIME, 2),
        supabase=supabase,
        ai=ai,
    )
