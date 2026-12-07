from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status

from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import get_request_id
from app.repositories.analytics_repo import AnalyticsRepository
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.offers_repo import OffersRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.analytics import DemoSeedRequest, DemoSeedResponse
from app.schemas.common import ApiSuccess, ResponseMeta

router = APIRouter(prefix="/demo", tags=["demo"])


@router.post(
    "/seed-sample-cafe",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[DemoSeedResponse],
)
async def seed_sample_cafe_workspace(
    _payload: DemoSeedRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> ApiSuccess[DemoSeedResponse]:
    """Creates an explicitly labelled fictional café sample workspace with Cold Coffee
    (₹120 price, ₹45 cost), a ₹2,000 7-day campaign, safe offer, and 7 days of 'demo'
    performance records without overwriting existing user data.
    """
    biz_repo = BusinessRepository(db)
    prod_repo = ProductRepository(db)
    mkt_repo = MarketingRepository(db)
    off_repo = OffersRepository(db)
    ana_repo = AnalyticsRepository(db)

    biz = await biz_repo.create(
        user=user,
        record={
            "name": "Monsoon Brew Café (Sample Demo)",
            "industry": "Café & Bakery",
            "description": "[SAMPLE DEMO WORKSPACE] Neighbourhood specialty coffee & iced beverages café.",
            "location": "Kothrud, Pune",
            "target_geography": "3 km radius around Kothrud college & office corridor",
            "business_goal": "Grow afternoon cold coffee walk-ins and WhatsApp takeaway orders",
            "marketing_budget_paise": 500000,
            "preferred_language": "en",
        },
    )
    biz_id = str(biz["id"])

    p1 = await prod_repo.create(
        user=user,
        record={
            "business_id": biz_id,
            "name": "Cold Coffee (Sample)",
            "category": "Cold Beverages",
            "description": "Chilled house-blend arabica cold coffee (350ml)",
            "selling_price_paise": 12000,
            "variable_cost_paise": 4500,
            "is_active": True,
        },
    )
    p2 = await prod_repo.create(
        user=user,
        record={
            "business_id": biz_id,
            "name": "Cold Coffee + Garlic Toast Pair (Sample)",
            "category": "Afternoon Combos",
            "description": "Signature cold coffee paired with toasted herb bread",
            "selling_price_paise": 18000,
            "variable_cost_paise": 7200,
            "is_active": True,
        },
    )

    today = date.today()
    start_dt = today - timedelta(days=6)
    camp = await mkt_repo.create_campaign(
        user=user,
        record={
            "business_id": biz_id,
            "name": "7-Day Cold Coffee Afternoon Drive (Sample Demo)",
            "objective": "Drive weekday 2 PM–6 PM cold coffee orders across Instagram & WhatsApp",
            "start_date": start_dt.isoformat(),
            "end_date": today.isoformat(),
            "budget_paise": 200000,
            "target_audience": "[SAMPLE HYPOTHESIS] College students and young office commuters near Kothrud",
            "selected_channels": ["Instagram", "WhatsApp"],
            "strategy": "[SAMPLE] Pair short pouring Reels on Instagram with a 10% profit-safe afternoon WhatsApp pickup code.",
            "status": "active",
            "generation_source": "fallback_template",
        },
    )
    camp_id = str(camp["id"])

    await mkt_repo.link_campaign_products(
        user=user,
        links=[
            {"campaign_id": camp_id, "product_id": str(p1["id"]), "business_id": biz_id},
            {"campaign_id": camp_id, "product_id": str(p2["id"]), "business_id": biz_id},
        ],
    )

    await mkt_repo.create_segments(
        user=user,
        records=[
            {
                "business_id": biz_id,
                "name": "Afternoon college & coaching students (Sample Hypothesis)",
                "description": "Students looking for a refreshing ₹100–₹130 break between 2 PM and 6 PM.",
                "customer_needs": "Fast takeaway service, upfront pricing, and group-friendly options.",
                "recommended_channels": ["Instagram", "WhatsApp"],
                "rationale": "Rule-based sample hypothesis: visual iced-coffee Reels perform strongly during warm afternoons.",
                "source": "fallback_template",
            },
            {
                "business_id": biz_id,
                "name": "Nearby office & WFH regulars (Sample Hypothesis)",
                "description": "Professionals within 2 km ordering afternoon pick-me-up beverages.",
                "customer_needs": "Zero-wait pre-order via WhatsApp and consistent taste.",
                "recommended_channels": ["WhatsApp"],
                "rationale": "Rule-based sample hypothesis: repeat WhatsApp broadcasts convert existing contacts at low cost.",
                "source": "fallback_template",
            },
        ],
    )

    await mkt_repo.create_activities(
        user=user,
        records=[
            {
                "campaign_id": camp_id,
                "scheduled_date": (start_dt + timedelta(days=i)).isoformat(),
                "platform": "Instagram" if i % 2 == 0 else "WhatsApp",
                "activity_type": "Reel / Post" if i % 2 == 0 else "Broadcast & Status",
                "description": f"[Sample Day {i + 1}] Promote Cold Coffee (₹120) afternoon pickup offer.",
                "completion_status": "completed" if i < 5 else "pending",
            }
            for i in range(7)
        ],
    )

    await mkt_repo.create_contents(
        user=user,
        records=[
            {
                "business_id": biz_id,
                "campaign_id": camp_id,
                "platform": "Instagram",
                "content_type": "instagram_caption",
                "language": "en",
                "content_body": "[SAMPLE] Beat the Pune afternoon slump with our freshly blended Cold Coffee at ₹120! Smooth, chilled, and ready in 3 minutes at Monsoon Brew Café.",
                "call_to_action": "Drop by Kothrud between 2 PM & 6 PM or DM 'BREW' to pre-order.",
                "hashtags": [
                    "#MonsoonBrewCafe",
                    "#PuneColdCoffee",
                    "#KothrudFoodies",
                    "#SampleDemo",
                ],
                "generation_source": "fallback_template",
            },
            {
                "business_id": biz_id,
                "campaign_id": camp_id,
                "platform": "WhatsApp",
                "content_type": "whatsapp_message",
                "language": "mr",
                "content_body": "[SAMPLE] नमस्कार! Monsoon Brew Café (कोथरूड) मध्ये आज दुपारी २ ते ६ दरम्यान आमची स्पेशल कोल्ड कॉफी फक्त ₹108 (10% सवलत) मध्ये आस्वाद घ्या!",
                "call_to_action": "ऑर्डर तयार ठेवण्यासाठी या मेसेजला 'COLD' रिप्लाय द्या.",
                "hashtags": [],
                "generation_source": "fallback_template",
            },
        ],
    )

    # 10% safe discount on ₹120 Cold Coffee -> ₹108 final price, ₹63 unit profit (58.33% gross margin)
    await off_repo.create_offer(
        user=user,
        record={
            "business_id": biz_id,
            "campaign_id": camp_id,
            "product_id": str(p1["id"]),
            "offer_type": "percentage_discount",
            "original_price_paise": 12000,
            "cost_snapshot_paise": 4500,
            "discount_basis_points": 1000,
            "final_price_paise": 10800,
            "gross_profit_paise": 6300,
        },
    )

    # 7 days of explicitly labelled 'demo' performance records across Instagram & WhatsApp
    demo_rows = []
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
    for idx in range(7):
        dt_iso = (start_dt + timedelta(days=idx)).isoformat()
        ig = ig_daily[idx]
        wa = wa_daily[idx]
        demo_rows.append(
            {
                "campaign_id": camp_id,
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
        demo_rows.append(
            {
                "campaign_id": camp_id,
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

    created_perf = await ana_repo.create_performance_records(user=user, records=demo_rows)

    return ApiSuccess(
        data=DemoSeedResponse(
            business_id=UUID(biz_id),
            business_name=str(biz["name"]),
            campaign_id=UUID(camp_id),
            product_ids=[UUID(str(p1["id"])), UUID(str(p2["id"]))],
            records_created=len(created_perf),
            notice="Created explicitly labelled sample café workspace with 14 demo performance records.",
        ),
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
