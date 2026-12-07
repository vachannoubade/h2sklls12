from __future__ import annotations

from dataclasses import asdict
from datetime import date, timedelta
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.ai.dependencies import get_ai_generator
from app.ai.generator import MarketingIntelligenceGenerator
from app.analytics.engine import compute_analytics_bundle
from app.api.tracking import get_tracking_service
from app.domain.campaign_economics import calculate_campaign_contribution_economics
from app.domain.offers import evaluate_product_offer
from app.middleware.error_handlers import get_request_id
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.domain import SupportedLanguage
from app.schemas.marketing import ContentGenerateRequest, ContentPreviewResponse, ContentType
from app.schemas.offers import OfferSimulationResponse
from app.schemas.tracking import (
    CampaignEconomicsRequest,
    CampaignEconomicsResponse,
    PublicEventCreateRequest,
    PublicEventRecordResponse,
    PublicPromoOffer,
    PublicPromoPageResponse,
)
from app.services.tracking_service import TrackingService

router = APIRouter(prefix="/public", tags=["public"])

DEMO_SLUG = "demo-monsoon-cold-coffee"
DEMO_BUSINESS_ID = UUID("00000000-0000-4000-8000-0000000000d1")
DEMO_CAMPAIGN_ID = UUID("00000000-0000-4000-8000-0000000000c1")

_DEMO_BUSINESS: dict[str, Any] = {
    "id": str(DEMO_BUSINESS_ID),
    "name": "Monsoon Brew Café (Sample Demo)",
    "industry": "Café & Bakery",
    "location": "Kothrud, Pune, Maharashtra",
    "target_geography": "3 km around Kothrud college & office corridor",
    "business_goal": "Grow weekday 2 PM–6 PM cold coffee orders without eroding margin",
    "preferred_language": "en",
}

_DEMO_PRODUCTS: list[dict[str, Any]] = [
    {
        "id": "00000000-0000-4000-8000-0000000000a1",
        "name": "Cold Coffee (350ml)",
        "category": "Cold Beverages",
        "selling_price_paise": 12000,
        "variable_cost_paise": 4500,
    },
    {
        "id": "00000000-0000-4000-8000-0000000000a2",
        "name": "Cold Coffee + Garlic Toast Pair",
        "category": "Afternoon Combos",
        "selling_price_paise": 18000,
        "variable_cost_paise": 7200,
    },
]

_DEMO_PROMO_PAGE = PublicPromoPageResponse(
    slug=DEMO_SLUG,
    channel="QR Poster & Instagram Bio",
    headline="10% Off Chilled House-Blend Cold Coffee (2 PM – 6 PM)",
    description=(
        "[SAMPLE DEMO PROMOTION] Show code BREW10 at Monsoon Brew Café, Kothrud or tap "
        "below to send an afternoon pickup inquiry. This is an isolated public demo page."
    ),
    cta_label="Preview WhatsApp inquiry action",
    cta_type="visit",
    destination_url="",
    promo_code="BREW10",
    expires_at=None,
    business_name="Monsoon Brew Café (Sample Demo)",
    business_industry="Café & Bakery",
    business_location="Kothrud, Pune, Maharashtra",
    campaign_name="7-Day Cold Coffee Afternoon Drive (Sample Demo)",
    offer=PublicPromoOffer(
        offer_type="percentage_discount",
        original_price_paise=12000,
        discount_basis_points=1000,
        final_price_paise=10800,
        product_name="Cold Coffee (350ml)",
    ),
    is_demo=True,
)


class PublicOfferSimulateRequest(BaseModel):
    product_name: str = Field(default="Cold Coffee (350ml)", min_length=1, max_length=120)
    selling_price_paise: int = Field(default=12000, ge=0, le=10_000_000)
    variable_cost_paise: int = Field(default=4500, ge=0, le=10_000_000)
    discount_basis_points: int = Field(default=1000, ge=0, le=10_000)
    target_min_margin_basis_points: int = Field(default=2500, ge=0, le=10_000)


class PublicContentPreviewRequest(BaseModel):
    platform: Literal["Instagram", "WhatsApp", "Facebook"] = "Instagram"
    content_type: ContentType = "instagram_caption"
    language: SupportedLanguage = "en"
    custom_focus: str = Field(default="Afternoon 2 PM–6 PM chilled cold coffee special", max_length=180)


def _build_demo_records() -> list[dict[str, Any]]:
    today = date.today()
    start_dt = today - timedelta(days=6)
    ig_daily = [
        (420, 610, 48, 22, 3, 22000, 36000),
        (510, 740, 62, 29, 4, 24000, 48000),
        (480, 690, 55, 25, 3, 22000, 36000),
        (620, 880, 79, 36, 5, 26000, 60000),
        (590, 830, 71, 34, 4, 24000, 48000),
        (710, 990, 92, 44, 6, 28000, 72000),
        (680, 950, 86, 41, 5, 26000, 60000),
    ]
    wa_daily = [
        (140, None, 38, 19, 4, 4000, 43200),
        (165, None, 44, 24, 5, 4000, 54000),
        (150, None, 40, 21, 4, 4000, 43200),
        (190, None, 52, 28, 6, 4500, 64800),
        (175, None, 47, 25, 5, 4500, 54000),
        (210, None, 61, 33, 7, 5000, 75600),
        (205, None, 58, 31, 6, 5000, 64800),
    ]
    rows: list[dict[str, Any]] = []
    for idx in range(7):
        dt_iso = (start_dt + timedelta(days=idx)).isoformat()
        ig = ig_daily[idx]
        wa = wa_daily[idx]
        rows.append(
            {
                "campaign_id": str(DEMO_CAMPAIGN_ID),
                "date": dt_iso,
                "platform": "Instagram",
                "reach": ig[0],
                "impressions": ig[1],
                "engagements": ig[2],
                "clicks": ig[3],
                "conversions": ig[4],
                "spend_paise": ig[5],
                "attributed_revenue_paise": ig[6],
                "data_source": "demo",
            }
        )
        rows.append(
            {
                "campaign_id": str(DEMO_CAMPAIGN_ID),
                "date": dt_iso,
                "platform": "WhatsApp",
                "reach": wa[0],
                "impressions": wa[1],
                "engagements": wa[2],
                "clicks": wa[3],
                "conversions": wa[4],
                "spend_paise": wa[5],
                "attributed_revenue_paise": wa[6],
                "data_source": "demo",
            }
        )
    return rows


@router.get("/promo/{slug}", response_model=ApiSuccess[PublicPromoPageResponse])
async def get_public_promo_page(
    slug: str,
    request: Request,
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[PublicPromoPageResponse]:
    if slug.strip().lower() == DEMO_SLUG:
        return ApiSuccess(
            data=_DEMO_PROMO_PAGE,
            meta=ResponseMeta(request_id=get_request_id(request)),
        )
    page = await service.get_public_promo(slug)
    return ApiSuccess(
        data=page,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post("/promo/{slug}/events", response_model=ApiSuccess[PublicEventRecordResponse])
async def record_public_promo_event(
    slug: str,
    payload: PublicEventCreateRequest,
    request: Request,
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[PublicEventRecordResponse]:
    if slug.strip().lower() == DEMO_SLUG:
        return ApiSuccess(
            data=PublicEventRecordResponse(
                recorded=True,
                deduplicated=False,
                event_type=payload.event_type,
                note=(
                    "Sample demo interaction recorded in sandbox preview only "
                    "(not written to any private user workspace)."
                ),
            ),
            meta=ResponseMeta(request_id=get_request_id(request)),
        )

    forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
    client_ip_hint = forwarded or (request.client.host if request.client else "unknown")
    res = await service.record_public_event(
        slug=slug,
        req=payload,
        user_agent=request.headers.get("User-Agent", ""),
        client_ip_hint=client_ip_hint,
    )
    return ApiSuccess(
        data=res,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("/demo/workspace", response_model=ApiSuccess[dict[str, Any]])
async def get_public_demo_workspace(request: Request) -> ApiSuccess[dict[str, Any]]:
    """Isolated read-only fictional sample workspace for public evaluators.

    Never queries or exposes any authenticated user's database rows.
    """
    records = _build_demo_records()
    summary, daily_series, platform_series, recommendations = compute_analytics_bundle(
        records=records,
        campaign_id=DEMO_CAMPAIGN_ID,
        excluded_demo_count=0,
    )
    default_offer = evaluate_product_offer(12000, 4500, 1000, 2500, "Cold Coffee (350ml)")
    default_offer_resp = OfferSimulationResponse(
        product_id=UUID(str(_DEMO_PRODUCTS[0]["id"])),
        product_name=str(_DEMO_PRODUCTS[0]["name"]),
        **asdict(default_offer),
    )
    default_econ = calculate_campaign_contribution_economics(
        selling_price_paise=12000,
        variable_cost_paise=4500,
        discount_basis_points=1000,
        ad_spend_paise=200000,
        expected_units_sold=45,
    )
    return ApiSuccess(
        data={
            "is_demo": True,
            "data_source": "demo",
            "notice": (
                "Explicitly labelled fictional café workspace ('Monsoon Brew Café'). "
                "Isolated from all real user accounts. Create a free account to save your own data."
            ),
            "business": _DEMO_BUSINESS,
            "products": _DEMO_PRODUCTS,
            "promo_page": _DEMO_PROMO_PAGE.model_dump(mode="json"),
            "sample_funnel": {
                "data_source": "demo",
                "page_visits": 318,
                "cta_clicks": 94,
                "inquiry_intents": 51,
                "confirmed_redemptions": 37,
                "confirmed_revenue_paise": 399600,
                "disclosure": (
                    "Sample funnel illustrating separation of visits, CTA clicks, inquiries, "
                    "and owner-confirmed purchases."
                ),
            },
            "offer_simulation": default_offer_resp.model_dump(mode="json"),
            "campaign_economics": CampaignEconomicsResponse.model_validate(
                default_econ, from_attributes=True
            ).model_dump(mode="json"),
            "analytics": {
                "summary": summary.model_dump(mode="json"),
                "daily_series": [d.model_dump(mode="json") for d in daily_series],
                "platform_series": [p.model_dump(mode="json") for p in platform_series],
                "recommendations": [r.model_dump(mode="json") for r in recommendations],
            },
        },
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post("/demo/simulate-offer", response_model=ApiSuccess[OfferSimulationResponse])
async def simulate_public_demo_offer(
    payload: PublicOfferSimulateRequest,
    request: Request,
) -> ApiSuccess[OfferSimulationResponse]:
    result = evaluate_product_offer(
        selling_price_paise=payload.selling_price_paise,
        variable_cost_paise=payload.variable_cost_paise,
        discount_basis_points=payload.discount_basis_points,
        target_min_margin_basis_points=payload.target_min_margin_basis_points,
        product_name=payload.product_name,
    )
    return ApiSuccess(
        data=OfferSimulationResponse(
            product_id=UUID(str(_DEMO_PRODUCTS[0]["id"])),
            product_name=payload.product_name,
            **asdict(result),
        ),
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post("/demo/campaign-economics", response_model=ApiSuccess[CampaignEconomicsResponse])
async def calculate_public_demo_economics(
    payload: CampaignEconomicsRequest,
    request: Request,
) -> ApiSuccess[CampaignEconomicsResponse]:
    selling = payload.selling_price_paise if payload.selling_price_paise is not None else 12000
    cost = payload.variable_cost_paise if payload.variable_cost_paise is not None else 4500
    result = calculate_campaign_contribution_economics(
        selling_price_paise=selling,
        variable_cost_paise=cost,
        discount_basis_points=payload.discount_basis_points,
        ad_spend_paise=payload.ad_spend_paise,
        expected_units_sold=payload.expected_units_sold,
    )
    return ApiSuccess(
        data=CampaignEconomicsResponse.model_validate(result, from_attributes=True),
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post("/demo/preview-content", response_model=ApiSuccess[ContentPreviewResponse])
async def preview_public_demo_content(
    payload: PublicContentPreviewRequest,
    request: Request,
    generator: MarketingIntelligenceGenerator = Depends(get_ai_generator),
) -> ApiSuccess[ContentPreviewResponse]:
    """Rate-limited public content preview (EN/HI/MR) for the sample café demo.

    Strictly rate-limited by RateLimitMiddleware (default 5 req/hour/IP) and cached
    under an isolated demo namespace to protect Gemini free-tier quota.
    """
    req = ContentGenerateRequest(
        business_id=DEMO_BUSINESS_ID,
        platform=payload.platform,
        content_type=payload.content_type,
        language=payload.language,
        custom_focus=payload.custom_focus,
    )
    preview = await generator.generate_single_content(
        business=_DEMO_BUSINESS,
        products=_DEMO_PRODUCTS,
        req=req,
        user_id="public-demo",
    )
    return ApiSuccess(
        data=preview,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
