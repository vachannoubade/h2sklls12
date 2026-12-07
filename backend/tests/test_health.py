import httpx
import pytest

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.main import create_app
from app.repositories.supabase_client import SupabaseDataClient

EXPECTED_TABLES = [
    "businesses",
    "products",
    "customer_segments",
    "campaigns",
    "campaign_products",
    "campaign_activities",
    "generated_contents",
    "offers",
    "performance_records",
    "recommendations",
]


def _probe_settings() -> Settings:
    return Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_publishable_key="sb_publishable_test_key",
    )


def _schema_payload() -> dict[str, object]:
    return {
        "schema_version": "0003",
        "tables": {
            name: {"present": True, "rls_enabled": True, "policy_count": 3}
            for name in EXPECTED_TABLES
        },
    }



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
    assert data["stage"] == "competition_hardening"
    assert data["python_version"] is None
    assert data["supabase"]["auth_verification_mode"] == "redacted"
    assert data["readiness"] == "blocked"
    assert any("not configured" in reason for reason in data["readiness_reasons"])
    assert data["supabase"]["configured"] is False
    assert data["supabase"]["live_connectivity"] == "unconfigured"
    assert data["supabase"]["schema_status"] == "unconfigured"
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


async def test_schema_probe_rejection_is_never_reported_as_ready() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/auth/v1/health"):
            return httpx.Response(200, json={"version": "test"})
        return httpx.Response(403, json={"message": "permission denied"})

    client = SupabaseDataClient(
        _probe_settings(), http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )
    try:
        probe = await client.check_health()
    finally:
        await client.aclose()

    assert probe.connectivity == "connected"
    assert probe.schema_ready is None
    assert probe.schema_status == "unverified"
    assert probe.schema_status != "ready"
    assert "NOT proof" in probe.detail


async def test_schema_probe_detects_missing_tables_from_postgrest_404() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/auth/v1/health"):
            return httpx.Response(200, json={"version": "test"})
        return httpx.Response(
            404,
            json={
                "code": "PGRST202",
                "message": "Could not find the function public.marketmate_schema_status",
            },
        )

    client = SupabaseDataClient(
        _probe_settings(), http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )
    try:
        probe = await client.check_health()
    finally:
        await client.aclose()

    assert probe.schema_ready is False
    assert probe.schema_status == "incomplete"
    assert "0001_initial_schema.sql" in probe.detail


async def test_verified_schema_and_authenticated_read_probe() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/auth/v1/health"):
            return httpx.Response(200, json={"version": "test"})
        if request.url.path.endswith("/rpc/marketmate_schema_status"):
            return httpx.Response(200, json=_schema_payload())
        if request.url.path.endswith("/rest/v1/businesses"):
            assert request.headers["authorization"] == "Bearer verified-user-token"
            return httpx.Response(200, json=[])
        return httpx.Response(404, json={"code": "PGRST205"})

    client = SupabaseDataClient(
        _probe_settings(), http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )
    user = AuthenticatedUser(
        user_id="11111111-2222-3333-4444-555555555555",
        email="owner@shop.in",
        role="authenticated",
        raw_token="verified-user-token",
    )
    try:
        probe = await client.check_health(user=user)
    finally:
        await client.aclose()

    assert probe.schema_ready is True
    assert probe.schema_status == "ready"
    assert probe.schema_version == "0003"
    assert probe.authenticated_crud == "verified"
