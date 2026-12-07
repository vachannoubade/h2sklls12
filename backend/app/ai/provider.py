from dataclasses import dataclass
from typing import Protocol

from app.config.settings import Settings


@dataclass(frozen=True)
class AIProviderStatus:
    configured: bool
    provider: str
    model: str
    mode: str
    detail: str


class AIProvider(Protocol):
    @property
    def provider_name(self) -> str: ...

    @property
    def model_name(self) -> str: ...

    def is_configured(self) -> bool: ...

    def status(self) -> AIProviderStatus: ...


class ConfigurableAIProvider:
    """Stage 00 provider-independent AI boundary.

    Reports configuration and availability without executing live AI calls.
    Stage 02 will implement structured JSON generation, timeout/retry guards,
    caching, and deterministic template fallbacks behind this interface.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def provider_name(self) -> str:
        return self._settings.ai_provider.strip().lower() or "gemini"

    @property
    def model_name(self) -> str:
        return self._settings.ai_model.strip() or "gemini-2.5-flash"

    def is_configured(self) -> bool:
        return self._settings.ai_configured

    def status(self) -> AIProviderStatus:
        if self.is_configured():
            return AIProviderStatus(
                configured=True,
                provider=self.provider_name,
                model=self.model_name,
                mode="live_ready",
                detail=(
                    f"{self.provider_name} ({self.model_name}) credentials configured; "
                    "live generation activates in Stage 02."
                ),
            )
        return AIProviderStatus(
            configured=False,
            provider=self.provider_name,
            model=self.model_name,
            mode="fallback_only",
            detail=(
                "No AI API key configured in backend/.env. "
                "Application operates normally; deterministic fallback templates will be used."
            ),
        )
