from __future__ import annotations

import httpx
from fastapi import Depends, Request

from app.ai.cache import TenantScopedAICache
from app.ai.generator import MarketingIntelligenceGenerator
from app.config.settings import Settings, get_settings


def get_ai_generator(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> MarketingIntelligenceGenerator:
    """Return a MarketingIntelligenceGenerator backed by the app's pooled HTTP client
    and tenant-isolated TTL/LRU cache.
    """
    http_client: httpx.AsyncClient | None = getattr(request.app.state, "ai_http_client", None)
    cache: TenantScopedAICache | None = getattr(request.app.state, "ai_cache", None)
    if cache is None and settings.ai_cache_max_entries > 0 and settings.ai_cache_ttl_seconds > 0:
        cache = TenantScopedAICache(
            max_entries=settings.ai_cache_max_entries,
            ttl_seconds=settings.ai_cache_ttl_seconds,
        )
        request.app.state.ai_cache = cache
    return MarketingIntelligenceGenerator(
        settings=settings,
        http_client=http_client,
        cache=cache,
    )
