from typing import Literal

from pydantic import BaseModel


class SupabaseHealthStatus(BaseModel):
    configured: bool
    auth_verification_mode: Literal[
        "jwks_asymmetric", "hs256_secret", "unconfigured", "redacted"
    ]
    live_connectivity: Literal[
        "connected",
        "unconfigured",
        "unreachable",
        "invalid_credentials",
    ]
    schema_status: Literal[
        "unconfigured",
        "unknown",
        "unverified",
        "unavailable",
        "incomplete",
        "ready",
    ]
    schema_ready: bool | None = None
    schema_version: str | None = None
    authenticated_crud: Literal[
        "unconfigured",
        "unverified",
        "verified",
        "failed",
    ]
    detail: str


class AIHealthStatus(BaseModel):
    configured: bool
    provider: str
    model: str
    mode: Literal["live_verified", "configured_unverified", "fallback_only"]
    detail: str


class HealthPayload(BaseModel):
    """Application liveness is separate from external integration readiness."""

    status: Literal["ok", "degraded"]
    readiness: Literal["ready", "degraded", "blocked"]
    readiness_reasons: list[str]
    service: str
    version: str
    environment: str
    stage: str
    python_version: str | None = None
    uptime_seconds: float
    supabase: SupabaseHealthStatus
    ai: AIHealthStatus
