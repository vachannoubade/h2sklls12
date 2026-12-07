from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "MarketMate AI"
    app_version: str = "1.0.0"
    app_env: str = Field(default="development")
    app_host: str = Field(default="127.0.0.1")
    app_port: int = Field(default=8000)
    cors_origins: str = Field(default="http://localhost:5173,http://127.0.0.1:5173")

    # Supabase configuration (never expose secret keys to frontend)
    supabase_url: str = Field(default="")
    supabase_publishable_key: str = Field(default="")
    supabase_jwt_issuer: str = Field(default="")
    supabase_jwt_audience: str = Field(default="authenticated")
    supabase_jwks_url: str = Field(default="")
    supabase_jwt_secret: SecretStr = Field(default=SecretStr(""))

    # AI provider configuration (server-side only; free-tier Gemini default)
    ai_provider: str = Field(default="gemini")
    ai_model: str = Field(default="gemini-3.5-flash-lite")
    gemini_api_key: SecretStr = Field(default=SecretStr(""))
    ai_timeout_seconds: int = Field(default=18, ge=3, le=60)
    ai_overall_timeout_seconds: int = Field(default=25, ge=5, le=90)
    ai_max_retries: int = Field(default=2, ge=0, le=3)
    ai_max_output_tokens: int = Field(default=3000, ge=256, le=8192)
    ai_cache_ttl_seconds: int = Field(default=600, ge=0, le=3600)
    ai_cache_max_entries: int = Field(default=256, ge=0, le=2048)

    # Security & abuse protection settings (in-memory, zero paid infra)
    rate_limit_enabled: bool = Field(default=True)
    rate_limit_general_per_min: int = Field(default=120, ge=10, le=10000)
    rate_limit_ai_per_min: int = Field(default=15, ge=1, le=1000)
    rate_limit_public_track_per_min: int = Field(default=60, ge=5, le=5000)
    rate_limit_public_demo_ai_per_hour: int = Field(default=5, ge=1, le=100)
    max_request_body_bytes: int = Field(default=1_048_576, ge=4096, le=10_485_760)
    tracking_hash_salt: SecretStr = Field(default=SecretStr(""))

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def supabase_base_url(self) -> str:
        return self.supabase_url.strip().rstrip("/")

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_base_url and self.supabase_publishable_key.strip())

    @property
    def supabase_effective_issuer(self) -> str:
        if self.supabase_jwt_issuer.strip():
            return self.supabase_jwt_issuer.strip().rstrip("/")
        if self.supabase_base_url:
            return f"{self.supabase_base_url}/auth/v1"
        return ""

    @property
    def supabase_effective_jwks_url(self) -> str:
        if self.supabase_jwks_url.strip():
            return self.supabase_jwks_url.strip()
        if self.supabase_base_url:
            return f"{self.supabase_base_url}/auth/v1/.well-known/jwks.json"
        return ""

    @property
    def has_jwt_secret(self) -> bool:
        return bool(self.supabase_jwt_secret.get_secret_value().strip())

    @property
    def auth_verification_mode(self) -> str:
        if self.supabase_effective_jwks_url:
            return "jwks_asymmetric"
        if self.has_jwt_secret:
            return "hs256_secret"
        return "unconfigured"

    @property
    def ai_configured(self) -> bool:
        if self.ai_provider.strip().lower() == "gemini":
            return bool(self.gemini_api_key.get_secret_value().strip())
        return False


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
