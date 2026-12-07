"""Opt-in live integration test against the real Supabase project.

This test is skipped unless every prerequisite below is supplied by the operator:

    MARKETMATE_LIVE_TEST=1
    MARKETMATE_TEST_EMAIL=<existing Supabase Auth account email>
    MARKETMATE_TEST_PASSWORD=<its password>

It uses the real publishable key and project URL from ``backend/.env``, signs in
through Supabase Auth, and exercises the real FastAPI app against live
PostgreSQL with RLS enabled. No route interception, fake JWT, or mocked
repository is used.

Optional cross-user RLS verification:

    MARKETMATE_TEST_EMAIL_B=<second account email>
    MARKETMATE_TEST_PASSWORD_B=<its password>

Optional live-AI assertion:

    MARKETMATE_REQUIRE_LIVE_AI=1   (fails if generation falls back)
"""

from __future__ import annotations

import os
from datetime import date, timedelta
from typing import Any

import httpx
import pytest

from app.config.settings import Settings
from app.main import create_app

LIVE_ENABLED = os.getenv("MARKETMATE_LIVE_TEST", "").strip() == "1"
EMAIL = os.getenv("MARKETMATE_TEST_EMAIL", "").strip()
PASSWORD = os.getenv("MARKETMATE_TEST_PASSWORD", "")
EMAIL_B = os.getenv("MARKETMATE_TEST_EMAIL_B", "").strip()
PASSWORD_B = os.getenv("MARKETMATE_TEST_PASSWORD_B", "")
REQUIRE_LIVE_AI = os.getenv("MARKETMATE_REQUIRE_LIVE_AI", "").strip() == "1"

async def _sign_in(
    http: httpx.AsyncClient, base_url: str, api_key: str, email: str, password: str
) -> tuple[str, str]:
    response = await http.post(
        f"{base_url}/auth/v1/token",
        params={"grant_type": "password"},
        headers={"apikey": api_key, "Content-Type": "application/json"},
        json={"email": email, "password": password},
    )
    if response.status_code != 200:
        pytest.fail(
            "Supabase Auth sign-in failed with HTTP "
            f"{response.status_code}: {response.text[:300]}"
        )
    payload = response.json()
    token = payload.get("access_token")
    user = payload.get("user") or {}
    if not token or not user.get("id"):
        pytest.fail("Supabase Auth response did not contain an access token and user id.")
    return str(token), str(user["id"])


def _data(response: httpx.Response) -> Any:
    body = response.json()
    assert body.get("ok") is True, body
    return body["data"]


@pytest.mark.asyncio
@pytest.mark.skipif(
    not (LIVE_ENABLED and EMAIL and PASSWORD),
    reason=(
        "Live integration test skipped: set MARKETMATE_LIVE_TEST=1, "
        "MARKETMATE_TEST_EMAIL and MARKETMATE_TEST_PASSWORD to run it."
    ),
)
async def test_live_supabase_auth_rls_campaign_bundle_and_analytics() -> None:
    settings = Settings()
    if not settings.supabase_configured:
        pytest.skip("Live test skipped: backend/.env has no Supabase URL/publishable key.")

    api_key = settings.supabase_publishable_key.strip()
    base_url = settings.supabase_base_url

    async with httpx.AsyncClient(timeout=30.0) as auth_http:
        token_a, user_a = await _sign_in(auth_http, base_url, api_key, EMAIL, PASSWORD)
        token_b: str | None = None
        if EMAIL_B and PASSWORD_B:
            token_b, _ = await _sign_in(auth_http, base_url, api_key, EMAIL_B, PASSWORD_B)

    app = create_app(settings)
    headers_a = {"Authorization": f"Bearer {token_a}"}
    created_business_id: str | None = None
    created_campaign_id: str | None = None
    created_product_id: str | None = None

    transport = httpx.ASGITransport(app=app)
    # ASGITransport does not run FastAPI's lifespan on its own, so enter it
    # explicitly to obtain the real pooled Supabase client.
    async with app.router.lifespan_context(app), httpx.AsyncClient(
        transport=transport, base_url="http://marketmate-live-test"
    ) as client:
        try:
            # 1. Real schema + authenticated RLS read readiness.
            health = _data(await client.get("/api/health", headers=headers_a))
            assert health["supabase"]["live_connectivity"] == "connected"
            assert health["supabase"]["schema_ready"] is True, health["supabase"]
            assert health["supabase"]["authenticated_crud"] == "verified"
            assert health["supabase"]["schema_status"] == "ready"
            if REQUIRE_LIVE_AI:
                assert health["ai"]["configured"] is True

            # 2. Create an isolated test business and product.
            suffix = f"{date.today().isoformat()}-{os.getpid()}"
            business = _data(
                await client.post(
                    "/api/businesses",
                    headers=headers_a,
                    json={
                        "name": f"MarketMate Live Test {suffix}",
                        "industry": "Café & Bakery",
                        "description": "Automated live integration test workspace.",
                        "location": "Pune",
                        "target_geography": "3 km",
                        "business_goal": "Verify live writes",
                        "marketing_budget_paise": 100000,
                        "preferred_language": "en",
                    },
                )
            )
            created_business_id = str(business["id"])
            assert business["owner_id"] == user_a

            product = _data(
                await client.post(
                    "/api/products",
                    headers=headers_a,
                    json={
                        "business_id": created_business_id,
                        "name": "Live Test Cold Coffee",
                        "description": "Temporary product created by the live test.",
                        "category": "Beverages",
                        "selling_price_paise": 12000,
                        "variable_cost_paise": 4500,
                        "is_active": True,
                    },
                )
            )
            created_product_id = str(product["id"])

            # 3. Generate a plan (live AI when configured, honest fallback otherwise).
            start = date.today() + timedelta(days=1)
            preview = _data(
                await client.post(
                    "/api/campaigns/generate",
                    headers=headers_a,
                    json={
                        "business_id": created_business_id,
                        "campaign_name": "Live Test 3-Day Coffee Drive",
                        "product_ids": [created_product_id],
                        "objective": "Verify the live campaign save transaction",
                        "budget_paise": 90000,
                        "duration_days": 3,
                        "start_date": start.isoformat(),
                        "preferred_platforms": ["Instagram", "WhatsApp"],
                        "language": "en",
                    },
                )
            )
            assert preview["generation_source"] in {"ai_generated", "fallback_template"}
            if REQUIRE_LIVE_AI:
                assert preview["generation_source"] == "ai_generated", preview["source_detail"]

            # 4. Atomic bundle save through save_campaign_bundle() under RLS.
            campaign = _data(
                await client.post(
                    "/api/campaigns",
                    headers=headers_a,
                    json={
                        "business_id": created_business_id,
                        "product_ids": [created_product_id],
                        "name": preview["campaign_name"],
                        "objective": preview["objective"],
                        "start_date": preview["start_date"],
                        "end_date": preview["end_date"],
                        "budget_paise": preview["budget_paise"],
                        "target_audience": preview["target_audience_summary"],
                        "selected_channels": preview["selected_channels"],
                        "strategy": preview["strategy"],
                        "status": "planned",
                        "generation_source": preview["generation_source"],
                        "segments": preview["segments"],
                        "activities": preview["activities"],
                        "contents": preview["contents"],
                    },
                )
            )
            created_campaign_id = str(campaign["id"])
            assert campaign["product_ids"] == [created_product_id]

            activated = _data(
                await client.patch(
                    f"/api/campaigns/{created_campaign_id}",
                    headers=headers_a,
                    json={"status": "active"},
                )
            )
            assert activated["status"] == "active"
            assert activated["product_ids"] == [created_product_id]

            # 5. Live analytics write and genuine-data scope.
            record = _data(
                await client.post(
                    "/api/performance",
                    headers=headers_a,
                    json={
                        "campaign_id": created_campaign_id,
                        "record_date": start.isoformat(),
                        "platform": "Instagram",
                        "reach": 100,
                        "impressions": 150,
                        "engagements": 12,
                        "clicks": 6,
                        "conversions": 1,
                        "spend_paise": 5000,
                        "attributed_revenue_paise": 9000,
                        "data_source": "manual",
                    },
                )
            )
            assert record["data_source"] == "manual"

            dashboard = _data(
                await client.get(
                    "/api/analytics/dashboard",
                    headers=headers_a,
                    params={"business_id": created_business_id},
                )
            )
            assert dashboard["data_scope"] == "genuine_only"
            assert dashboard["summary"]["record_count"] == 1
            assert dashboard["summary"]["demo_record_count"] == 0
            assert dashboard["summary"]["excluded_demo_count"] == 0
            assert dashboard["summary"]["total_attributed_revenue_paise"] == 9000

            # 6. Cross-user RLS, when a second live account is supplied.
            if token_b is not None:
                headers_b = {"Authorization": f"Bearer {token_b}"}
                denied_business = await client.get(
                    f"/api/businesses/{created_business_id}", headers=headers_b
                )
                denied_dashboard = await client.get(
                    "/api/analytics/dashboard",
                    headers=headers_b,
                    params={"business_id": created_business_id},
                )
                denied_campaign = await client.delete(
                    f"/api/campaigns/{created_campaign_id}", headers=headers_b
                )
                assert denied_business.status_code == 404
                assert denied_dashboard.status_code == 404
                assert denied_campaign.status_code == 404
        finally:
            # Best-effort cleanup of only the records this test created.
            if created_campaign_id:
                await client.delete(
                    f"/api/campaigns/{created_campaign_id}", headers=headers_a
                )
            if created_product_id:
                await client.delete(
                    f"/api/products/{created_product_id}", headers=headers_a
                )
            if created_business_id:
                await client.delete(
                    f"/api/businesses/{created_business_id}", headers=headers_a
                )


def test_live_test_scaffolding_is_opt_in() -> None:
    """Guardrail: live writes must never be enabled accidentally by CI defaults."""
    if LIVE_ENABLED:
        pytest.skip("Opt-in live integration mode is enabled.")
    assert not (EMAIL and PASSWORD and LIVE_ENABLED)
