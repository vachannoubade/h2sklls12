from typing import Any

import httpx
import pytest

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.repositories.supabase_client import SupabaseDataClient

USER = AuthenticatedUser(
    user_id="11111111-2222-3333-4444-555555555555",
    email="owner@shop.in",
    role="authenticated",
    raw_token="verified-user-token",
)


def _settings() -> Settings:
    return Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_publishable_key="sb_publishable_test_key",
    )


@pytest.mark.asyncio
async def test_request_all_as_user_paginates_until_short_page() -> None:
    total_rows = 225
    requests_seen: list[tuple[int, int]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer verified-user-token"
        offset = int(request.url.params["offset"])
        limit = int(request.url.params["limit"])
        requests_seen.append((offset, limit))
        page = [
            {"id": f"row-{index}"}
            for index in range(offset, min(offset + limit, total_rows))
        ]
        return httpx.Response(200, json=page)

    client = SupabaseDataClient(
        _settings(),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
    )
    try:
        rows = await client.request_all_as_user(
            user=USER,
            table="products",
            params={"select": "id", "order": "created_at.desc,id.asc"},
            page_size=100,
        )
    finally:
        await client.aclose()

    assert len(rows) == total_rows
    assert [row["id"] for row in rows[:2]] == ["row-0", "row-1"]
    assert requests_seen == [(0, 100), (100, 100), (200, 100)]


@pytest.mark.asyncio
async def test_rpc_forwards_user_token_and_returns_json_object() -> None:
    seen: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["path"] = request.url.path
        seen["authorization"] = request.headers["authorization"]
        seen["body"] = request.content.decode()
        return httpx.Response(
            200,
            json={"campaign": {"id": "campaign-1"}, "product_ids": ["product-1"]},
        )

    client = SupabaseDataClient(
        _settings(),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
    )
    try:
        result = await client.call_rpc_as_user(
            user=USER,
            function_name="save_campaign_bundle",
            payload={"p_bundle": {"business_id": "business-1"}},
        )
    finally:
        await client.aclose()

    assert seen["path"] == "/rest/v1/rpc/save_campaign_bundle"
    assert seen["authorization"] == "Bearer verified-user-token"
    assert '"p_bundle"' in seen["body"]
    assert result == {
        "campaign": {"id": "campaign-1"},
        "product_ids": ["product-1"],
    }
