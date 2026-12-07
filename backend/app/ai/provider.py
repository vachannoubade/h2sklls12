from dataclasses import dataclass
from typing import Protocol

from app.ai.cache import get_live_ai_state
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
        return self._settings.ai_model.strip() or "gemini-3.5-flash-lite"

    def is_configured(self) -> bool:
        return self._settings.ai_configured

    def status(self) -> AIProviderStatus:
        if self.is_configured():
            live_state = get_live_ai_state()
            if (
                live_state.last_verified_monotonic is not None
                and live_state.last_verified_model == self.model_name
                and live_state.last_failure_reason is None
            ):
                return AIProviderStatus(
                    configured=True,
                    provider=self.provider_name,
                    model=self.model_name,
                    mode="live_verified",
                    detail=(
                        f"{self.provider_name} ({self.model_name}) verified via a live "
                        "structured generation call in this runtime."
                    ),
                )
            return AIProviderStatus(
                configured=True,
                provider=self.provider_name,
                model=self.model_name,
                mode="configured_unverified",
                detail=(
                    f"{self.provider_name} ({self.model_name}) credentials are configured. "
                    "Configuration alone is not proof of live API readiness; a successful "
                    "generation response is required before claiming live AI availability."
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
