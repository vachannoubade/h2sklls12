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
        if not (EMAIL_B and PASSWORD_B):
            pytest.fail(
                "Release-gate live integration test requires Account B credentials "
                "(MARKETMATE_TEST_EMAIL_B and MARKETMATE_TEST_PASSWORD_B) to prove "
                "cross-user RLS isolation; refusing to silently skip cross-user assertions."
            )
        token_b, _ = await _sign_in(auth_http, base_url, api_key, EMAIL_B, PASSWORD_B)

    app = create_app(settings)
    headers_a = {"Authorization": f"Bearer {token_a}"}
    created_business_id: str | None = None
    created_campaign_id: str | None = None
    created_product_id: str | None = None
    created_link_id: str | None = None

    # Shared isolated test fixture constants & independently calculated expectations
    product_selling_price_paise = 12000  # ₹120.00
    product_variable_cost_paise = 4500   # ₹45.00
    safe_discount_bps = 1000             # 10.00%
    unsafe_discount_bps = 7500           # 75.00% (₹30.00 < ₹45.00 unit cost -> loss)
    target_min_margin_bps = 2000         # 20.00%
    manual_perf_spend_paise = 5000       # ₹50.00 (separate manual performance record)
    manual_perf_revenue_paise = 9000     # ₹90.00 (separate manual performance record)

    expected_discount_paise = (product_selling_price_paise * safe_discount_bps) // 10_000
    expected_final_price_paise = product_selling_price_paise - expected_discount_paise  # 10800
    expected_gross_profit_paise = expected_final_price_paise - product_variable_cost_paise  # 6300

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
                        "selling_price_paise": product_selling_price_paise,
                        "variable_cost_paise": product_variable_cost_paise,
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
                        "spend_paise": manual_perf_spend_paise,
                        "attributed_revenue_paise": manual_perf_revenue_paise,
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
            assert (
                dashboard["summary"]["total_attributed_revenue_paise"]
                == manual_perf_revenue_paise
            )

            # 5b. Live profit-protected offer simulation, unsafe rejection, and safe save
            safe_sim = _data(
                await client.post(
                    "/api/offers/simulate",
                    headers=headers_a,
                    json={
                        "product_id": created_product_id,
                        "discount_basis_points": safe_discount_bps,
                        "target_min_margin_basis_points": target_min_margin_bps,
                    },
                )
            )
            assert safe_sim["is_safe_to_save"] is True
            assert safe_sim["final_price_paise"] == expected_final_price_paise
            assert safe_sim["gross_profit_after_discount_paise"] == expected_gross_profit_paise

            unsafe_offer = await client.post(
                "/api/offers",
                headers=headers_a,
                json={
                    "business_id": created_business_id,
                    "campaign_id": created_campaign_id,
                    "product_id": created_product_id,
                    "offer_type": "percentage_discount",
                    "discount_basis_points": unsafe_discount_bps,
                    "target_min_margin_basis_points": target_min_margin_bps,
                },
            )
            assert unsafe_offer.status_code == 422

            saved_offer = _data(
                await client.post(
                    "/api/offers",
                    headers=headers_a,
                    json={
                        "business_id": created_business_id,
                        "campaign_id": created_campaign_id,
                        "product_id": created_product_id,
                        "offer_type": "percentage_discount",
                        "discount_basis_points": safe_discount_bps,
                        "target_min_margin_basis_points": target_min_margin_bps,
                    },
                )
            )
            assert saved_offer["final_price_paise"] == expected_final_price_paise
            assert saved_offer["gross_profit_paise"] == expected_gross_profit_paise

            # 5c. First-party tracking link, public promo page, deduped visit, CTA click vs confirmed redemption
            tracking_link = _data(
                await client.post(
                    "/api/tracking/links",
                    headers=headers_a,
                    json={
                        "business_id": created_business_id,
                        "campaign_id": created_campaign_id,
                        "offer_id": saved_offer["id"],
                        "channel": "QR Poster",
                        "headline": "Live Verification 10% Cold Coffee Offer",
                        "description": "Isolated live verification promo link.",
                        "cta_label": "Message on WhatsApp",
                        "cta_type": "whatsapp",
                        "destination_url": "https://wa.me/919999999999",
                        "promo_code": "LIVE10",
                    },
                )
            )
            created_link_id = str(tracking_link["id"])
            created_slug = str(tracking_link["slug"])

            promo_page = _data(await client.get(f"/api/public/promo/{created_slug}"))
            assert promo_page["slug"] == created_slug
            assert promo_page["promo_code"] == "LIVE10"
            assert "variable_cost_paise" not in promo_page
            assert "owner_id" not in promo_page
            assert promo_page["offer"] is not None
            assert promo_page["offer"]["final_price_paise"] == expected_final_price_paise
            assert "cost_snapshot_paise" not in promo_page["offer"]
            assert "gross_profit_paise" not in promo_page["offer"]

            visit_1 = _data(
                await client.post(
                    f"/api/public/promo/{created_slug}/events",
                    headers={"User-Agent": "Mozilla/5.0 MarketMateLiveTest/1.0"},
                    json={
                        "event_type": "page_visit",
                        "visitor_session_id": f"live_sess_{os.getpid()}_a",
                        "referrer_domain": "https://instagram.com",
                    },
                )
            )
            assert visit_1["recorded"] is True
            assert visit_1["deduplicated"] is False

            visit_dup = _data(
                await client.post(
                    f"/api/public/promo/{created_slug}/events",
                    headers={"User-Agent": "Mozilla/5.0 MarketMateLiveTest/1.0"},
                    json={
                        "event_type": "page_visit",
                        "visitor_session_id": f"live_sess_{os.getpid()}_a",
                        "referrer_domain": "instagram.com",
                    },
                )
            )
            assert visit_dup["recorded"] is False
            assert visit_dup["deduplicated"] is True

            cta_click = _data(
                await client.post(
                    f"/api/public/promo/{created_slug}/events",
                    headers={"User-Agent": "Mozilla/5.0 MarketMateLiveTest/1.0"},
                    json={
                        "event_type": "cta_click",
                        "visitor_session_id": f"live_sess_{os.getpid()}_a",
                        "referrer_domain": "",
                    },
                )
            )
            assert cta_click["recorded"] is True

            pre_funnel = _data(
                await client.get(
                    "/api/tracking/summary",
                    headers=headers_a,
                    params={"business_id": created_business_id, "campaign_id": created_campaign_id},
                )
            )
            assert pre_funnel["page_visits"] == 1
            assert pre_funnel["cta_clicks"] == 1
            assert pre_funnel["confirmed_redemptions"] == 0

            redemption = _data(
                await client.post(
                    "/api/tracking/redemptions",
                    headers=headers_a,
                    json={
                        "business_id": created_business_id,
                        "campaign_id": created_campaign_id,
                        "link_id": created_link_id,
                        "product_id": created_product_id,
                        "quantity": 1,
                        "sale_amount_paise": expected_final_price_paise,
                        "redemption_code": "LIVE10",
                        "notes": "Live test confirmed checkout",
                    },
                )
            )
            assert redemption["unit_cost_snapshot_paise"] == product_variable_cost_paise

            post_funnel = _data(
                await client.get(
                    "/api/tracking/summary",
                    headers=headers_a,
                    params={"business_id": created_business_id, "campaign_id": created_campaign_id},
                )
            )
            assert post_funnel["confirmed_redemptions"] == 1
            assert post_funnel["confirmed_revenue_paise"] == expected_final_price_paise
            assert post_funnel["confirmed_variable_cost_paise"] == product_variable_cost_paise
            assert post_funnel["confirmed_contribution_paise"] == expected_gross_profit_paise

            # 5d. Recommendations persistence
            saved_recs = _data(
                await client.post(
                    f"/api/recommendations/save/{created_campaign_id}",
                    headers=headers_a,
                )
            )
            assert len(saved_recs) >= 1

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
                denied_tracking = await client.get(
                    "/api/tracking/summary",
                    headers=headers_b,
                    params={"business_id": created_business_id},
                )
                denied_link_del = await client.delete(
                    f"/api/tracking/links/{created_link_id}", headers=headers_b
                )
                denied_campaign = await client.delete(
                    f"/api/campaigns/{created_campaign_id}", headers=headers_b
                )
                assert denied_business.status_code == 404
                assert denied_dashboard.status_code == 404
                assert denied_tracking.status_code == 404
                assert denied_link_del.status_code == 404
                assert denied_campaign.status_code == 404
        finally:
            # Best-effort cleanup of only the isolated records this test created.
            if created_link_id:
                await client.delete(
                    f"/api/tracking/links/{created_link_id}", headers=headers_a
                )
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


LIVE_AI_ENABLED = os.getenv("MARKETMATE_LIVE_AI_TEST", "").strip() == "1"


@pytest.mark.asyncio
@pytest.mark.skipif(
    not LIVE_AI_ENABLED,
    reason="Live Gemini test skipped: set MARKETMATE_LIVE_AI_TEST=1 to exercise real Google Gemini API.",
)
async def test_live_gemini_campaign_content_and_recommendations() -> None:
    """Genuine live Google Gemini API integration test (zero mocks)."""
    from uuid import UUID

    from app.ai.cache import TenantScopedAICache, get_live_ai_state, reset_live_ai_state
    from app.ai.generator import MarketingIntelligenceGenerator
    from app.analytics.engine import compute_analytics_bundle
    from app.schemas.marketing import CampaignGenerateRequest, ContentGenerateRequest

    reset_live_ai_state()
    settings = Settings()
    if not settings.ai_configured:
        pytest.skip("GEMINI_API_KEY is not configured in backend/.env.")

    business = {
        "id": "00000000-0000-4000-8000-000000000101",
        "name": "Kothrud Monsoon Brew",
        "industry": "Café & Bakery",
        "location": "Kothrud, Pune, Maharashtra",
        "target_geography": "3 km around Kothrud",
        "description": "Neighbourhood specialty iced coffee and baked snacks café.",
        "business_goal": "Grow weekday 2 PM–6 PM takeaway orders",
    }
    products = [
        {
            "id": "00000000-0000-4000-8000-000000000201",
            "name": "House Cold Coffee",
            "category": "Cold Beverages",
            "selling_price_paise": 12000,
            "description": "350ml chilled arabica cold coffee",
        }
    ]
    cache = TenantScopedAICache(max_entries=32, ttl_seconds=300)

    async with httpx.AsyncClient(follow_redirects=False, timeout=20.0) as http_client:
        gen = MarketingIntelligenceGenerator(settings, http_client=http_client, cache=cache)

        # 1. Live structured 5-day campaign plan
        plan = await gen.generate_campaign_plan(
            business=business,
            products=products,
            req=CampaignGenerateRequest(
                business_id=UUID(business["id"]),
                campaign_name="Monsoon Cold Coffee Drive",
                product_ids=[UUID(products[0]["id"])],
                objective="Increase weekday afternoon takeaway orders",
                budget_paise=200000,
                duration_days=5,
                preferred_platforms=["Instagram", "WhatsApp"],
                language="en",
            ),
            user_id="live-ai-test-user",
        )
        assert plan.generation_source == "ai_generated", plan.source_detail
        assert len(plan.segments) == 3
        assert len(plan.activities) == 5
        assert len(plan.contents) == 3

        # 2. Live multilingual (Hindi) content generation
        hi_content = await gen.generate_single_content(
            business=business,
            products=products,
            req=ContentGenerateRequest(
                business_id=UUID(business["id"]),
                platform="Instagram",
                content_type="instagram_caption",
                language="hi",
                custom_focus="2 PM to 6 PM chilled cold coffee special",
            ),
            user_id="live-ai-test-user",
        )
        assert hi_content.generation_source == "ai_generated", hi_content.source_detail
        assert len(hi_content.draft.content_body) > 20
        assert 3 <= len(hi_content.draft.hashtags) <= 10

        # 3. Live evidence-based performance recommendations
        sample_records = [
            {
                "campaign_id": "00000000-0000-4000-8000-000000000301",
                "date": "2026-12-04",
                "platform": "Instagram",
                "reach": 520,
                "impressions": 740,
                "engagements": 62,
                "clicks": 31,
                "conversions": 4,
                "spend_paise": 24000,
                "attributed_revenue_paise": 48000,
                "data_source": "manual",
            },
            {
                "campaign_id": "00000000-0000-4000-8000-000000000301",
                "date": "2026-12-05",
                "platform": "WhatsApp",
                "reach": 180,
                "impressions": None,
                "engagements": 46,
                "clicks": 26,
                "conversions": 6,
                "spend_paise": 4500,
                "attributed_revenue_paise": 64800,
                "data_source": "manual",
            },
            {
                "campaign_id": "00000000-0000-4000-8000-000000000301",
                "date": "2026-12-06",
                "platform": "Instagram",
                "reach": 610,
                "impressions": 860,
                "engagements": 74,
                "clicks": 38,
                "conversions": 5,
                "spend_paise": 26000,
                "attributed_revenue_paise": 60000,
                "data_source": "manual",
            },
        ]
        summary, _, platform_series, fallback = compute_analytics_bundle(sample_records)
        recs, source, detail = await gen.generate_performance_recommendations(
            user_id="live-ai-test-user",
            business=business,
            campaign_name="Monsoon Cold Coffee Drive",
            campaign_id=UUID("00000000-0000-4000-8000-000000000301"),
            summary=summary,
            platform_series=platform_series,
            fallback_recommendations=fallback,
        )
        assert source == "ai_generated", detail
        assert len(recs) >= 1
        assert get_live_ai_state().last_verified_model == settings.ai_model.strip()
