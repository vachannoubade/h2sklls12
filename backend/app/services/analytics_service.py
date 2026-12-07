from asyncio import gather
from uuid import UUID

from app.analytics.engine import compute_analytics_bundle
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import AppError
from app.repositories.analytics_repo import AnalyticsRepository
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.product_repo import ProductRepository
from app.schemas.analytics import (
    AnalyticsDashboardResponse,
    PerformanceCreateRequest,
    PerformanceRecordResponse,
    PerformanceUpdateRequest,
    RecommendationItem,
)


class AnalyticsService:
    def __init__(
        self,
        business_repo: BusinessRepository,
        product_repo: ProductRepository,
        marketing_repo: MarketingRepository,
        analytics_repo: AnalyticsRepository,
    ) -> None:
        self._businesses = business_repo
        self._products = product_repo
        self._marketing = marketing_repo
        self._analytics = analytics_repo

    async def get_business(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> dict[str, object]:
        biz = await self._businesses.get_by_id(user, business_id)
        if not biz:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )
        return biz

    async def get_campaign_name(
        self, user: AuthenticatedUser, campaign_id: UUID
    ) -> str:
        camp = await self._marketing.get_campaign(user, campaign_id)
        return str(camp.get("name") or "Selected campaign") if camp else "Selected campaign"

    async def record_performance(
        self, user: AuthenticatedUser, req: PerformanceCreateRequest
    ) -> PerformanceRecordResponse:
        campaign = await self._marketing.get_campaign(user, req.campaign_id)
        if not campaign:
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Campaign not found or inaccessible.",
                status_code=404,
            )

        rows = await self._analytics.create_performance_records(
            user=user,
            records=[
                {
                    "campaign_id": str(req.campaign_id),
                    "date": req.record_date.isoformat(),
                    "platform": req.platform,
                    "reach": req.reach,
                    "impressions": req.impressions,
                    "engagements": req.engagements,
                    "clicks": req.clicks,
                    "conversions": req.conversions,
                    "spend_paise": req.spend_paise,
                    "attributed_revenue_paise": req.attributed_revenue_paise,
                    "data_source": req.data_source,
                }
            ],
        )
        return PerformanceRecordResponse.model_validate(rows[0])

    async def update_performance(
        self,
        user: AuthenticatedUser,
        record_id: UUID,
        req: PerformanceUpdateRequest,
    ) -> PerformanceRecordResponse:
        updates = req.model_dump(exclude_unset=True)
        if not updates:
            raise AppError(
                code="EMPTY_UPDATE",
                message="Modify at least one metric before saving.",
                status_code=400,
            )
        updated = await self._analytics.update_performance_record(user, record_id, updates)
        if not updated:
            raise AppError(
                code="PERFORMANCE_RECORD_NOT_FOUND",
                message="Performance record not found or inaccessible.",
                status_code=404,
            )
        return PerformanceRecordResponse.model_validate(updated)

    async def get_dashboard(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
        include_demo: bool = False,
    ) -> AnalyticsDashboardResponse:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )

        products, campaigns = await gather(
            self._products.list_for_business(user, business_id),
            self._marketing.list_campaigns(user, business_id),
        )
        active_products_count = sum(1 for p in products if p.get("is_active"))
        saved_campaigns_count = len(campaigns)
        active_campaigns_count = sum(1 for c in campaigns if c.get("status") == "active")

        owned_camp_ids = [str(c["id"]) for c in campaigns]
        if campaign_id is not None:
            if str(campaign_id) not in owned_camp_ids:
                raise AppError(
                    code="CAMPAIGN_NOT_FOUND",
                    message="Selected campaign does not belong to this business.",
                    status_code=404,
                )
            target_camp_ids = [str(campaign_id)]
        else:
            target_camp_ids = owned_camp_ids

        all_records = await self._analytics.list_performance_for_campaigns(
            user, target_camp_ids
        )
        demo_records = [r for r in all_records if r.get("data_source") == "demo"]
        selected_records = all_records if include_demo else [
            r for r in all_records if r.get("data_source") != "demo"
        ]
        excluded_demo_count = 0 if include_demo else len(demo_records)
        data_scope = "include_demo" if include_demo else "genuine_only"

        summary, daily_series, platform_series, recommendations = compute_analytics_bundle(
            records=selected_records,
            campaign_id=campaign_id,
            excluded_demo_count=excluded_demo_count,
        )

        return AnalyticsDashboardResponse(
            business_id=business_id,
            campaign_id=campaign_id,
            data_scope=data_scope,  # type: ignore[arg-type]
            active_products_count=active_products_count,
            saved_campaigns_count=saved_campaigns_count,
            active_campaigns_count=active_campaigns_count,
            summary=summary,
            daily_series=daily_series,
            platform_series=platform_series,
            recommendations=recommendations,
            records=[PerformanceRecordResponse.model_validate(r) for r in selected_records],
        )

    async def persist_campaign_recommendations(
        self,
        user: AuthenticatedUser,
        campaign_id: UUID,
        include_demo: bool = False,
    ) -> list[RecommendationItem]:
        campaign = await self._marketing.get_campaign(user, campaign_id)
        if not campaign:
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Campaign not found or inaccessible.",
                status_code=404,
            )
        all_records = await self._analytics.list_performance_for_campaigns(
            user, [str(campaign_id)]
        )
        selected_records = all_records if include_demo else [
            r for r in all_records if r.get("data_source") != "demo"
        ]
        excluded_demo_count = 0 if include_demo else len(all_records) - len(selected_records)
        data_scope = "include_demo" if include_demo else "genuine_only"
        _, _, _, recs = compute_analytics_bundle(
            selected_records,
            campaign_id=campaign_id,
            excluded_demo_count=excluded_demo_count,
        )
        saved_rows = await self._analytics.create_recommendations(
            user=user,
            records=[
                {
                    "campaign_id": str(campaign_id),
                    "supporting_metrics": {
                        **r.supporting_metrics,
                        "data_scope": data_scope,
                        "record_count": len(selected_records),
                    },
                    "observation": r.observation,
                    "suggested_action": r.suggested_action,
                    "rationale": r.rationale,
                    "limitations": r.limitations,
                    "generation_source": r.generation_source,
                }
                for r in recs
            ],
        )
        return [
            RecommendationItem.model_validate({**row, "priority": recs[idx].priority})
            for idx, row in enumerate(saved_rows)
        ]
