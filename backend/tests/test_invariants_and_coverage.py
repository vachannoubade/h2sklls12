from __future__ import annotations

import asyncio
import json
import time
from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import UUID

import httpx
import jwt
import pytest
from hypothesis import given
from hypothesis import settings as h_settings
from hypothesis import strategies as st

from app.ai.cache import TenantScopedAICache, reset_live_ai_state
from app.ai.generator import MarketingIntelligenceGenerator, _normalize_hashtags
from app.analytics.contracts import safe_percentage, safe_ratio
from app.analytics.engine import compute_analytics_bundle
from app.auth.verifier import AuthenticatedUser, SupabaseTokenVerifier
from app.config.settings import Settings
from app.domain.campaign_economics import calculate_campaign_contribution_economics
from app.domain.money import (
    BASIS_POINTS_SCALE,
    calculate_offer_snapshot,
    format_inr_from_paise,
    rupees_to_paise,
)
from app.domain.offers import evaluate_product_offer
from app.main import create_app
from app.middleware.error_handlers import AppError
from app.middleware.security import SlidingWindowRateLimiter
from app.repositories.supabase_client import SupabaseDataClient
from app.schemas.marketing import CampaignGenerateRequest, ContentGenerateRequest

# ---------------------------------------------------------------------------
# 1. Property-Based Financial Invariants (Hypothesis)
# ---------------------------------------------------------------------------


@h_settings(max_examples=200)
@given(
    selling_price=st.integers(min_value=0, max_value=5_000_000),
    variable_cost=st.integers(min_value=0, max_value=5_000_000),
    discount_bps=st.integers(min_value=0, max_value=BASIS_POINTS_SCALE),
    target_margin_bps=st.integers(min_value=0, max_value=BASIS_POINTS_SCALE),
)
def test_property_offer_evaluation_financial_invariants(
    selling_price: int,
    variable_cost: int,
    discount_bps: int,
    target_margin_bps: int,
) -> None:
    res = evaluate_product_offer(
        selling_price_paise=selling_price,
        variable_cost_paise=variable_cost,
        discount_basis_points=discount_bps,
        target_min_margin_basis_points=target_margin_bps,
    )

    # Price bounds & conservative rounding (never overstates final price or profit)
    assert 0 <= res.final_price_paise <= selling_price
    assert res.final_price_paise * BASIS_POINTS_SCALE <= selling_price * (
        BASIS_POINTS_SCALE - discount_bps
    )
    assert res.gross_profit_after_discount_paise == res.final_price_paise - variable_cost

    # Safety invariant: safe offers must NEVER lose money or breach target margin floor
    if res.is_safe_to_save:
        assert res.safety_status == "safe"
        assert selling_price > 0
        assert res.gross_profit_after_discount_paise >= 0
        if target_margin_bps >= BASIS_POINTS_SCALE:
            assert variable_cost == 0 and res.final_price_paise > 0
        else:
            assert (
                (res.final_price_paise - variable_cost) * BASIS_POINTS_SCALE
                >= res.final_price_paise * target_margin_bps
            )

    # Exact max_safe_discount boundary invariant
    if res.max_safe_discount_basis_points is not None and selling_price > 0:
        at_limit = evaluate_product_offer(
            selling_price, variable_cost, res.max_safe_discount_basis_points, target_margin_bps
        )
        assert at_limit.is_safe_to_save is True
        if res.max_safe_discount_basis_points < BASIS_POINTS_SCALE:
            above_limit = evaluate_product_offer(
                selling_price,
                variable_cost,
                res.max_safe_discount_basis_points + 1,
                target_margin_bps,
            )
            assert above_limit.is_safe_to_save is False


@h_settings(max_examples=200)
@given(
    selling_price=st.integers(min_value=0, max_value=5_000_000),
    variable_cost=st.integers(min_value=0, max_value=5_000_000),
    discount_bps=st.integers(min_value=0, max_value=BASIS_POINTS_SCALE),
    ad_spend=st.integers(min_value=0, max_value=50_000_000),
    expected_units=st.integers(min_value=0, max_value=10_000),
)
def test_property_campaign_contribution_and_breakeven_invariants(
    selling_price: int,
    variable_cost: int,
    discount_bps: int,
    ad_spend: int,
    expected_units: int,
) -> None:
    res = calculate_campaign_contribution_economics(
        selling_price_paise=selling_price,
        variable_cost_paise=variable_cost,
        discount_basis_points=discount_bps,
        ad_spend_paise=ad_spend,
        expected_units_sold=expected_units,
    )
    assert res.gross_revenue_paise == res.offer_price_paise * expected_units
    assert res.total_variable_cost_paise == variable_cost * expected_units
    assert res.total_contribution_paise == res.unit_contribution_paise * expected_units
    assert res.net_contribution_profit_paise == res.total_contribution_paise - ad_spend

    if res.unit_contribution_paise <= 0:
        assert res.break_even_units is None
        assert res.profit_status == "unviable_unit_margin"
    elif ad_spend == 0:
        assert res.break_even_units == 0
    else:
        assert res.break_even_units is not None
        assert res.break_even_units * res.unit_contribution_paise >= ad_spend
        assert (res.break_even_units - 1) * res.unit_contribution_paise < ad_spend


def test_money_and_economics_boundary_validations() -> None:
    assert format_inr_from_paise(-125050) == "-₹1,250.50"
    assert format_inr_from_paise(12345678900) == "₹12,34,56,789.00"
    assert rupees_to_paise("0.01") == 1
    assert safe_percentage(10, 0) is None
    assert safe_ratio(10, 0) is None

    with pytest.raises(ValueError):
        calculate_offer_snapshot(-1, 100, 0)
    with pytest.raises(ValueError):
        calculate_offer_snapshot(100, 50, 10001)
    with pytest.raises(ValueError):
        evaluate_product_offer(-10, 5, 0, 2000)
    with pytest.raises(ValueError):
        evaluate_product_offer(100, 5, 10001, 2000)
    with pytest.raises(ValueError):
        evaluate_product_offer(100, 5, 0, 10001)
    with pytest.raises(ValueError):
        calculate_campaign_contribution_economics(
            selling_price_paise=-1,
            variable_cost_paise=0,
            discount_basis_points=0,
            ad_spend_paise=0,
            expected_units_sold=0,
        )
    with pytest.raises(ValueError):
        calculate_campaign_contribution_economics(
            selling_price_paise=100,
            variable_cost_paise=50,
            discount_basis_points=10001,
            ad_spend_paise=0,
            expected_units_sold=0,
        )
    with pytest.raises(ValueError):
        calculate_campaign_contribution_economics(
            selling_price_paise=100,
            variable_cost_paise=50,
            discount_basis_points=0,
            ad_spend_paise=0,
            expected_units_sold=-1,
        )

    # Exact breakeven status check
    exact = calculate_campaign_contribution_economics(
        selling_price_paise=10000,
        variable_cost_paise=5000,
        discount_basis_points=0,
        ad_spend_paise=25000,
        expected_units_sold=5,
    )
    assert exact.profit_status == "breakeven"
    assert exact.net_contribution_profit_paise == 0


# ---------------------------------------------------------------------------
# 2. AI Generator Resilience, Multilingual Fallbacks & Cache Isolation
# ---------------------------------------------------------------------------


def test_ai_cache_ttl_expiry_and_lru_eviction() -> None:
    cache = TenantScopedAICache(max_entries=2, ttl_seconds=1)
    cache.set("k1", "v1")
    cache.set("k2", "v2")
    assert cache.get("k1") == "v1"  # promotes k1 to MRU
    cache.set("k3", "v3")  # evicts k2 (LRU)
    assert cache.get("k2") is None
    assert cache.get("k1") == "v1"
    assert len(cache) == 2

    # Force expiry check via monotonic offset
    cache._store["k1"] = (time.monotonic() - 1.0, "v1")
    assert cache.get("k1") is None
    cache.clear()
    assert len(cache) == 0

    disabled = TenantScopedAICache(max_entries=0, ttl_seconds=0)
    disabled.set("a", "b")
    assert disabled.get("a") is None


@pytest.mark.parametrize("language", ["en", "hi", "mr"])
@pytest.mark.parametrize(
    ("platform", "content_type"),
    [
        ("Instagram", "instagram_caption"),
        ("Instagram", "reel_hook"),
        ("WhatsApp", "whatsapp_message"),
    ],
)
@pytest.mark.asyncio
async def test_multilingual_deterministic_fallback_all_formats(
    language: str, platform: str, content_type: str
) -> None:
    settings = Settings(_env_file=None, gemini_api_key="")
    gen = MarketingIntelligenceGenerator(settings)
    business = {"id": "b1", "name": "Chai Point", "industry": "Cafe", "location": "Pune"}
    products = [{"id": "p1", "name": "Masala Chai", "selling_price_paise": 4000}]
    res = await gen.generate_single_content(
        business=business,
        products=products,
        req=ContentGenerateRequest(
            business_id=UUID("00000000-0000-4000-8000-000000000001"),
            platform=platform,  # type: ignore[arg-type]
            content_type=content_type,  # type: ignore[arg-type]
            language=language,  # type: ignore[arg-type]
            custom_focus="Evening special",
        ),
    )
    assert res.generation_source == "fallback_template"
    assert len(res.draft.content_body.strip()) > 10
    if platform == "WhatsApp":
        assert res.draft.hashtags == []
    else:
        assert len(res.draft.hashtags) >= 3


@pytest.mark.parametrize(
    ("status_code", "body", "expected_snippet"),
    [
        (401, {"error": "unauthorized"}, "rejected the configured credentials"),
        (404, {"error": "not found"}, "not available for this API key"),
        (429, {"error": "quota"}, "rate-limited"),
        (500, {"error": "server"}, "temporary server error"),
        (400, {"error": "bad request"}, "temporary server error"),
        (200, {"candidates": [{"content": {"parts": [{"text": "not-json"}]}}]}, "valid structured JSON"),
        (200, {"candidates": [{"content": {"parts": [{"text": "{\"wrong\": true}"}]}}]}, "marketing-content validation"),
    ],
)
@pytest.mark.asyncio
async def test_gemini_error_and_malicious_payload_handling_falls_back_safely(
    status_code: int, body: dict[str, Any], expected_snippet: str
) -> None:
    reset_live_ai_state()

    def handler(_request: httpx.Request) -> httpx.Response:
        headers = {"Retry-After": "0"} if status_code == 429 else {}
        return httpx.Response(status_code, json=body, headers=headers)

    settings = Settings(
        _env_file=None,
        gemini_api_key="test-key",
        ai_model="gemini-3.5-flash-lite",
        ai_max_retries=1,
        ai_timeout_seconds=5,
        ai_overall_timeout_seconds=10,
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as mock_http:
        gen = MarketingIntelligenceGenerator(settings, http_client=mock_http)
        res = await gen.generate_single_content(
            business={"id": "b1", "name": "Shop", "industry": "Retail", "location": "Mumbai"},
            products=[],
            req=ContentGenerateRequest(
                business_id=UUID("00000000-0000-4000-8000-000000000001"),
                platform="Instagram",
                content_type="instagram_caption",
                language="en",
                custom_focus="Sale",
            ),
        )
        assert res.generation_source == "fallback_template"
        assert expected_snippet in res.source_detail
    reset_live_ai_state()


@pytest.mark.asyncio
async def test_gemini_campaign_normalization_parses_fenced_json_and_validates_strictly() -> None:
    reset_live_ai_state()
    valid_bundle = {
        "target_audience_summary": "Local Pune cafe lovers",
        "strategy": "Pair Instagram Reels with WhatsApp pickup broadcasts.",
        "marketing_rationale": "Combines discovery with direct order conversion.",
        "segments": [
            {
                "name": f"Segment {i}",
                "description": "Local buyers",
                "customer_needs": "Fresh coffee",
                "recommended_channels": ["Instagram", "WhatsApp"],
                "rationale": "Hypothesis",
            }
            for i in range(3)
        ],
        "activities": [
            {
                "day_offset": i,
                "platform": "Instagram" if i % 2 == 0 else "WhatsApp",
                "activity_type": "Post",
                "description": f"Day {i + 1} activity",
            }
            for i in range(3)
        ],
        "contents": [
            {
                "platform": "Instagram",
                "content_type": "instagram_caption",
                "language": "en",
                "content_body": "Fresh coffee today!",
                "call_to_action": "Visit now",
                "hashtags": ["Coffee", "#Pune", "LocalCafe", "Fresh"],
            },
            {
                "platform": "Instagram",
                "content_type": "reel_hook",
                "language": "en",
                "content_body": "Stop scrolling for iced coffee!",
                "call_to_action": "DM us",
                "hashtags": ["#IcedCoffee", "#PuneCafe", "#Monsoon"],
            },
            {
                "platform": "WhatsApp",
                "content_type": "whatsapp_message",
                "language": "en",
                "content_body": "Reply YES to reserve your chilled coffee.",
                "call_to_action": "Reply YES",
                "hashtags": [],
            },
        ],
    }

    def handler(_request: httpx.Request) -> httpx.Response:
        fenced = f"```json\n{json.dumps(valid_bundle)}\n```"
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": fenced}]}}]},
        )

    settings = Settings(_env_file=None, gemini_api_key="test-key", ai_model="gemini-3.5-flash-lite")
    cache = TenantScopedAICache(max_entries=16, ttl_seconds=300)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as mock_http:
        gen = MarketingIntelligenceGenerator(settings, http_client=mock_http, cache=cache)
        req = CampaignGenerateRequest(
            business_id=UUID("00000000-0000-4000-8000-000000000001"),
            campaign_name="3-Day Drive",
            product_ids=[UUID("00000000-0000-4000-8000-000000000002")],
            objective="Grow afternoon orders",
            budget_paise=100000,
            duration_days=3,
            start_date=date(2026, 12, 10),
            preferred_platforms=["Instagram", "WhatsApp"],
            language="en",
        )
        business = {"id": "00000000-0000-4000-8000-000000000001", "name": "Brew", "industry": "Cafe"}
        products = [{"id": "00000000-0000-4000-8000-000000000002", "name": "Coffee", "selling_price_paise": 12000}]

        plan = await gen.generate_campaign_plan(business, products, req, user_id="user-1")
        assert plan.generation_source == "ai_generated"
        assert len(plan.activities) == 3
        assert _normalize_hashtags(["  #a b ", "", 123, "#a b"]) == ["#ab"]

        # Cache hit for same user, cache miss would occur for different user
        cached_plan = await gen.generate_campaign_plan(business, products, req, user_id="user-1")
        assert "cached" in cached_plan.source_detail
    reset_live_ai_state()


# ---------------------------------------------------------------------------
# 3. Adversarial Security, Rate-Limit Spoofing & Supabase Error Mapping
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_adversarial_xff_spoofing_cannot_bypass_rate_limit_and_invalid_content_length() -> None:
    settings = Settings(
        _env_file=None,
        rate_limit_enabled=True,
        rate_limit_public_demo_ai_per_hour=2,
        gemini_api_key="",
    )
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "platform": "Instagram",
            "content_type": "instagram_caption",
            "language": "en",
            "custom_focus": "Test",
        }
        # Attacker varies leftmost X-Forwarded-For hop while rightmost real proxy IP stays fixed
        r1 = await client.post(
            "/api/public/demo/preview-content",
            headers={"X-Forwarded-For": "10.0.0.1, 203.0.113.50"},
            json=payload,
        )
        r2 = await client.post(
            "/api/public/demo/preview-content",
            headers={"X-Forwarded-For": "10.0.0.2, 203.0.113.50"},
            json=payload,
        )
        r3 = await client.post(
            "/api/public/demo/preview-content",
            headers={"X-Forwarded-For": "10.0.0.3, 203.0.113.50"},
            json=payload,
        )
        assert r1.status_code == 200
        assert r2.status_code == 200
        assert r3.status_code == 429

        # Invalid Content-Length header returns 400
        bad_len = await client.post(
            "/api/public/demo/simulate-offer",
            headers={"Content-Length": "not-a-number", "Content-Type": "application/json"},
            content=b"{}",
        )
        assert bad_len.status_code == 400


def test_rate_limiter_evicts_when_bucket_table_fills() -> None:
    limiter = SlidingWindowRateLimiter()
    for i in range(4100):
        allowed, _ = limiter.check(f"bucket-{i}", limit=5, window_seconds=60)
        assert allowed is True
    assert len(limiter._buckets) <= 4096


@pytest.mark.parametrize(
    ("status_code", "pg_code", "expected_status", "expected_app_code"),
    [
        (404, "PGRST202", 503, "SCHEMA_MIGRATION_REQUIRED"),
        (404, "PGRST205", 503, "SCHEMA_MIGRATION_REQUIRED"),
        (404, "P0002", 404, "RECORD_NOT_FOUND"),
        (400, "22023", 422, "VALIDATION_ERROR"),
        (400, "22P02", 422, "VALIDATION_ERROR"),
        (403, "42501", 403, "FORBIDDEN"),
        (400, "23503", 400, "INVALID_REFERENCE"),
        (409, "23505", 409, "DUPLICATE_RECORD"),
        (400, "23502", 422, "VALIDATION_ERROR"),
        (400, "23514", 422, "VALIDATION_ERROR"),
        (500, "XX000", 502, "DATABASE_REQUEST_FAILED"),
    ],
)
def test_supabase_error_mapping_covers_every_pg_code(
    status_code: int, pg_code: str, expected_status: int, expected_app_code: str
) -> None:
    resp = httpx.Response(status_code, json={"code": pg_code, "message": "db error"})
    with pytest.raises(AppError) as exc_info:
        SupabaseDataClient._raise_mapped_error(resp)
    assert exc_info.value.status_code == expected_status
    assert exc_info.value.code == expected_app_code


@pytest.mark.asyncio
async def test_supabase_client_health_probes_and_public_rpc_errors() -> None:
    settings = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_publishable_key="pub-key",
    )

    # 1. Invalid credentials (401 on auth health)
    def auth_401(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"message": "invalid api key"})

    c1 = SupabaseDataClient(
        settings, http_client=httpx.AsyncClient(transport=httpx.MockTransport(auth_401))
    )
    p1 = await c1.check_health()
    assert p1.connectivity == "invalid_credentials"
    await c1.aclose()

    # 2. RLS disabled on a table -> schema_ready = False
    def rls_off(req: httpx.Request) -> httpx.Response:
        if req.url.path.endswith("/auth/v1/health"):
            return httpx.Response(200, json={"version": "1"})
        return httpx.Response(
            200,
            json={
                "schema_version": "0004",
                "tables": {"businesses": {"present": True, "rls_enabled": False, "policy_count": 0}},
            },
        )

    c2 = SupabaseDataClient(
        settings, http_client=httpx.AsyncClient(transport=httpx.MockTransport(rls_off))
    )
    p2 = await c2.check_health()
    assert p2.schema_ready is False
    assert "Row Level Security is not enabled" in p2.detail
    await c2.aclose()

    # 3. Pagination overflow guard raises 413 RESULT_SET_TOO_LARGE
    def infinite_rows(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=[{"id": "1"}])

    c3 = SupabaseDataClient(
        settings, http_client=httpx.AsyncClient(transport=httpx.MockTransport(infinite_rows))
    )
    user = AuthenticatedUser("11111111-1111-1111-1111-111111111111", "a@b.in", "authenticated", "tok")
    with pytest.raises(AppError) as exc:
        await c3.request_all_as_user(user, "businesses", page_size=1)
    assert exc.value.status_code == 413
    assert exc.value.code == "RESULT_SET_TOO_LARGE"
    await c3.aclose()


def test_jwt_verifier_rejects_alg_none_and_unconfigured_modes() -> None:
    verifier = SupabaseTokenVerifier(Settings(_env_file=None))
    unsigned = jwt.encode(
        {
            "sub": "11111111-1111-1111-1111-111111111111",
            "role": "authenticated",
            "aud": "authenticated",
            "exp": datetime.now(UTC) + timedelta(minutes=10),
        },
        "",
        algorithm="none",
    )
    with pytest.raises(AppError) as exc:
        verifier.verify(unsigned)
    assert exc.value.status_code == 401

    hs_token = jwt.encode(
        {
            "sub": "11111111-1111-1111-1111-111111111111",
            "role": "authenticated",
            "aud": "authenticated",
            "exp": datetime.now(UTC) + timedelta(minutes=10),
        },
        "secret-at-least-32-bytes-long-for-hs256",
        algorithm="HS256",
    )
    with pytest.raises(AppError) as exc2:
        verifier.verify(hs_token)
    assert exc2.value.status_code == 503
    assert exc2.value.code == "AUTH_NOT_CONFIGURED"


@pytest.mark.asyncio
async def test_concurrent_duplicate_public_tracking_events_deduplicate_atomically() -> None:
    from app.repositories.supabase_client import get_supabase_data_client
    from tests.test_tracking_and_economics import OWNER_A, TrackingInMemorySupabase

    settings = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_publishable_key="pub-test",
        rate_limit_enabled=False,
    )
    fake_db = TrackingInMemorySupabase(settings)
    now = datetime.now(UTC).isoformat()
    fake_db.tables["businesses"].append(
        {"id": "b1", "owner_id": OWNER_A, "name": "Brew", "industry": "Cafe", "location": "Pune"}
    )
    fake_db.tables["campaigns"].append({"id": "c1", "business_id": "b1", "name": "Drive"})
    fake_db.tables["campaign_links"].append(
        {
            "id": "l1",
            "business_id": "b1",
            "campaign_id": "c1",
            "slug": "concurrent-promo",
            "channel": "QR",
            "headline": "Offer",
            "description": "",
            "cta_label": "Chat",
            "cta_type": "whatsapp",
            "destination_url": "",
            "promo_code": "C10",
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
    )

    app = create_app(settings)
    app.dependency_overrides[get_supabase_data_client] = lambda: fake_db
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        responses = await asyncio.gather(
            *[
                client.post(
                    "/api/public/promo/concurrent-promo/events",
                    headers={"User-Agent": "Mozilla/5.0 Chrome/130"},
                    json={
                        "event_type": "page_visit",
                        "visitor_session_id": "same_concurrent_visitor_1",
                        "referrer_domain": "instagram.com",
                    },
                )
                for _ in range(10)
            ]
        )
    recorded_count = sum(1 for r in responses if r.status_code == 200 and r.json()["data"]["recorded"])
    deduped_count = sum(1 for r in responses if r.status_code == 200 and r.json()["data"]["deduplicated"])
    assert recorded_count == 1
    assert deduped_count == 9
    assert len(fake_db.tables["campaign_events"]) == 1


def test_analytics_low_cvr_and_fallback_recommendation_rules_include_success_metrics() -> None:
    low_cvr_records = [
        {
            "campaign_id": "00000000-0000-4000-8000-000000000010",
            "date": f"2026-12-0{d}",
            "platform": "Instagram",
            "reach": 400,
            "impressions": 600,
            "engagements": 40,
            "clicks": 20,
            "conversions": 1 if d == 1 else 0,
            "spend_paise": 10000,
            "attributed_revenue_paise": 12000 if d == 1 else 0,
            "data_source": "manual",
        }
        for d in (1, 2, 3)
    ]
    summary, _, _, recs = compute_analytics_bundle(low_cvr_records)
    assert summary.conversion_rate_pct is not None and summary.conversion_rate_pct < 3.5
    assert any("3.5%" in r.success_metric for r in recs)
    assert all(bool(r.success_metric) for r in recs)
