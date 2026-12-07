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
    ai_timeout_seconds: int = Field(default=15, ge=3, le=60)
    ai_overall_timeout_seconds: int = Field(default=20, ge=5, le=90)
    ai_max_retries: int = Field(default=2, ge=0, le=3)
    ai_max_output_tokens: int = Field(default=3000, ge=256, le=8192)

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
