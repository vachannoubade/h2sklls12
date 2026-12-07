import httpx
import pytest

from app.config.settings import Settings
from app.main import create_app


@pytest.mark.asyncio
async def test_health_endpoint_returns_real_status_without_credentials() -> None:
    settings = Settings(
        _env_file=None,
        supabase_url="",
        supabase_publishable_key="",
        gemini_api_key="",
    )
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/health")

    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["meta"]["request_id"]
    assert body["meta"]["timestamp"].endswith("Z")

    data = body["data"]
    assert data["status"] == "ok"
    assert data["service"] == "MarketMate AI"
    assert data["stage"] == "final_mvp"
    assert data["supabase"]["configured"] is False
    assert data["supabase"]["live_connectivity"] == "unconfigured"
    assert data["supabase"]["schema_ready"] is None
    assert data["ai"]["configured"] is False
    assert data["ai"]["mode"] == "fallback_only"


@pytest.mark.asyncio
async def test_unknown_api_route_returns_standard_error_envelope() -> None:
    app = create_app(Settings(_env_file=None))
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/non-existent-route")

    assert response.status_code == 404
    body = response.json()
    assert body["ok"] is False
    assert body["error"]["code"] == "HTTP_404"
    assert body["meta"]["request_id"]
