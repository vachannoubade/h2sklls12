"""Reproducible local performance benchmark suite for MarketMate AI.

Measures:
  1. Financial offer evaluation latency (10,000 calls)
  2. Campaign contribution-profit & break-even economics latency (10,000 calls)
  3. Python analytics engine computation latency (10,000 performance rows, 5 runs)
  4. FastAPI ASGI endpoint request latency (/api/health, /api/public/demo/workspace,
     /api/public/demo/simulate-offer, /api/public/demo/campaign-economics)
  5. Optional live Gemini generation latency (cache miss vs tenant-isolated cache hit)
     when --live-ai is passed and GEMINI_API_KEY is configured.

All values are genuinely executed and printed with exact test conditions.
"""

from __future__ import annotations

import argparse
import asyncio
import statistics
import time
from datetime import date, timedelta
from typing import Any
from uuid import UUID

import httpx

from app.ai.cache import TenantScopedAICache
from app.ai.generator import MarketingIntelligenceGenerator
from app.analytics.engine import compute_analytics_bundle
from app.config.settings import Settings
from app.domain.campaign_economics import calculate_campaign_contribution_economics
from app.domain.offers import evaluate_product_offer
from app.main import create_app
from app.schemas.marketing import ContentGenerateRequest


def _generate_perf_rows(count: int) -> list[dict[str, Any]]:
    platforms = ("Instagram", "WhatsApp", "Facebook", "Local Walk-in")
    start = date(2026, 1, 1)
    return [
        {
            "campaign_id": f"00000000-0000-4000-8000-{i % 20:012d}",
            "date": (start + timedelta(days=i % 180)).isoformat(),
            "platform": platforms[i % len(platforms)],
            "reach": 250 + (i % 500),
            "impressions": None if i % 4 == 0 else 400 + (i % 700),
            "engagements": 25 + (i % 60),
            "clicks": 15 + (i % 35),
            "conversions": i % 7,
            "spend_paise": 15000 + (i % 5) * 2000,
            "attributed_revenue_paise": 30000 + (i % 9) * 4000,
            "data_source": "manual",
        }
        for i in range(count)
    ]


def bench_financial(iterations: int = 10_000) -> dict[str, float]:
    # Warm-up
    evaluate_product_offer(12000, 4500, 1000, 2500, "Cold Coffee")
    t0 = time.perf_counter()
    for i in range(iterations):
        evaluate_product_offer(12000, 4500, (i % 60) * 100, 2500, "Cold Coffee")
    offer_ms = (time.perf_counter() - t0) * 1000

    calculate_campaign_contribution_economics(
        selling_price_paise=12000,
        variable_cost_paise=4500,
        discount_basis_points=1000,
        ad_spend_paise=200000,
        expected_units_sold=40,
    )
    t1 = time.perf_counter()
    for i in range(iterations):
        calculate_campaign_contribution_economics(
            selling_price_paise=12000,
            variable_cost_paise=4500,
            discount_basis_points=(i % 50) * 100,
            ad_spend_paise=200000,
            expected_units_sold=20 + (i % 60),
        )
    econ_ms = (time.perf_counter() - t1) * 1000
    return {
        "offer_10k_total_ms": round(offer_ms, 2),
        "offer_per_call_us": round((offer_ms * 1000) / iterations, 2),
        "economics_10k_total_ms": round(econ_ms, 2),
        "economics_per_call_us": round((econ_ms * 1000) / iterations, 2),
    }


def bench_analytics(rows_count: int = 10_000, runs: int = 5) -> dict[str, float]:
    rows = _generate_perf_rows(rows_count)
    compute_analytics_bundle(rows)  # warm-up
    timings: list[float] = []
    for _ in range(runs):
        t0 = time.perf_counter()
        compute_analytics_bundle(rows)
        timings.append((time.perf_counter() - t0) * 1000)
    return {
        "rows": float(rows_count),
        "median_ms": round(statistics.median(timings), 2),
        "min_ms": round(min(timings), 2),
        "max_ms": round(max(timings), 2),
    }


async def bench_asgi_requests(runs: int = 25) -> dict[str, dict[str, float]]:
    settings = Settings(
        _env_file=None,
        supabase_url="",
        supabase_publishable_key="",
        gemini_api_key="",
        rate_limit_enabled=False,
    )
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    endpoints = [
        ("GET /api/health", "GET", "/api/health", None),
        ("GET /api/public/demo/workspace", "GET", "/api/public/demo/workspace", None),
        (
            "POST /api/public/demo/simulate-offer",
            "POST",
            "/api/public/demo/simulate-offer",
            {
                "product_name": "Cold Coffee",
                "selling_price_paise": 12000,
                "variable_cost_paise": 4500,
                "discount_basis_points": 1000,
                "target_min_margin_basis_points": 2500,
            },
        ),
        (
            "POST /api/public/demo/campaign-economics",
            "POST",
            "/api/public/demo/campaign-economics",
            {
                "selling_price_paise": 12000,
                "variable_cost_paise": 4500,
                "discount_basis_points": 1000,
                "ad_spend_paise": 200000,
                "expected_units_sold": 40,
            },
        ),
    ]
    results: dict[str, dict[str, float]] = {}
    async with httpx.AsyncClient(transport=transport, base_url="http://bench") as client:
        for label, method, path, body in endpoints:
            await client.request(method, path, json=body)  # warm-up
            samples: list[float] = []
            for _ in range(runs):
                t0 = time.perf_counter()
                res = await client.request(method, path, json=body)
                assert res.status_code == 200, (label, res.status_code)
                samples.append((time.perf_counter() - t0) * 1000)
            results[label] = {
                "median_ms": round(statistics.median(samples), 2),
                "p95_ms": round(sorted(samples)[int(len(samples) * 0.95) - 1], 2),
            }
    return results


async def bench_live_ai() -> dict[str, Any]:
    settings = Settings()
    if not settings.ai_configured:
        return {"status": "skipped", "reason": "GEMINI_API_KEY not configured"}

    cache = TenantScopedAICache(max_entries=16, ttl_seconds=300)
    business = {
        "id": "00000000-0000-4000-8000-000000000101",
        "name": "Monsoon Brew Café",
        "industry": "Café & Bakery",
        "location": "Kothrud, Pune",
        "business_goal": "Increase weekday afternoon orders",
    }
    products = [{"id": "00000000-0000-4000-8000-000000000201", "name": "Cold Coffee", "selling_price_paise": 12000}]
    req = ContentGenerateRequest(
        business_id=UUID(business["id"]),
        platform="Instagram",
        content_type="instagram_caption",
        language="en",
        custom_focus="2 PM–6 PM chilled coffee offer",
    )

    async with httpx.AsyncClient(follow_redirects=False, timeout=20.0) as http_client:
        gen = MarketingIntelligenceGenerator(settings, http_client=http_client, cache=cache)
        t0 = time.perf_counter()
        first = await gen.generate_single_content(business, products, req, user_id="bench-user")
        miss_ms = (time.perf_counter() - t0) * 1000

        t1 = time.perf_counter()
        second = await gen.generate_single_content(business, products, req, user_id="bench-user")
        hit_ms = (time.perf_counter() - t1) * 1000

    return {
        "model": settings.ai_model,
        "first_source": first.generation_source,
        "first_detail": first.source_detail,
        "cache_miss_ms": round(miss_ms, 2),
        "second_detail": second.source_detail,
        "cache_hit_ms": round(hit_ms, 3),
    }


async def main() -> None:
    parser = argparse.ArgumentParser(description="MarketMate AI Benchmark Suite")
    parser.add_argument("--live-ai", action="store_true", help="Include live Gemini timing")
    args = parser.parse_args()

    print("=== Financial Calculations (10,000 iterations) ===")
    print(bench_financial())
    print("\n=== Python Analytics Engine (10,000 rows, 5 runs) ===")
    print(bench_analytics())
    print("\n=== FastAPI ASGI Request Latency (25 runs each) ===")
    for k, v in (await bench_asgi_requests()).items():
        print(f"  {k}: median={v['median_ms']} ms, p95={v['p95_ms']} ms")
    if args.live_ai:
        print("\n=== Live Google Gemini Generation (Miss vs Tenant-Isolated Cache Hit) ===")
        print(await bench_live_ai())


if __name__ == "__main__":
    asyncio.run(main())
