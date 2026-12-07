from typing import Literal

from pydantic import BaseModel


class SupabaseHealthStatus(BaseModel):
    configured: bool
    auth_verification_mode: Literal["jwks_asymmetric", "hs256_secret", "unconfigured"]
    live_connectivity: Literal["connected", "unconfigured", "unreachable"]
    schema_ready: bool | None = None
    detail: str


class AIHealthStatus(BaseModel):
    configured: bool
    provider: str
    model: str
    mode: Literal["live_ready", "fallback_only"]
    detail: str


class HealthPayload(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    stage: str
    python_version: str
    uptime_seconds: float
    supabase: SupabaseHealthStatus
    ai: AIHealthStatus
