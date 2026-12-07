from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel

from app.ai.dependencies import get_ai_generator
from app.ai.generator import MarketingIntelligenceGenerator
from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import get_request_id
from app.repositories.analytics_repo import AnalyticsRepository
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.analytics import (
    AnalyticsDashboardResponse,
    PerformanceCreateRequest,
    PerformanceRecordResponse,
    PerformanceUpdateRequest,
    RecommendationItem,
)
from app.schemas.common import ApiSuccess, ResponseMeta
from app.services.analytics_service import AnalyticsService

router = APIRouter(tags=["analytics"])


def get_analytics_service(
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> AnalyticsService:
    return AnalyticsService(
        business_repo=BusinessRepository(db),
        product_repo=ProductRepository(db),
        marketing_repo=MarketingRepository(db),
        analytics_repo=AnalyticsRepository(db),
    )


@router.get("/analytics/dashboard", response_model=ApiSuccess[AnalyticsDashboardResponse])
async def get_analytics_dashboard(
    request: Request,
    business_id: UUID = Query(...),
    campaign_id: UUID | None = Query(default=None),
    include_demo: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    service: AnalyticsService = Depends(get_analytics_service),
) -> ApiSuccess[AnalyticsDashboardResponse]:
    payload = await service.get_dashboard(
        user=user,
        business_id=business_id,
        campaign_id=campaign_id,
        include_demo=include_demo,
    )
    return ApiSuccess(
        data=payload,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "/performance",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[PerformanceRecordResponse],
)
async def create_performance_record(
    payload: PerformanceCreateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: AnalyticsService = Depends(get_analytics_service),
) -> ApiSuccess[PerformanceRecordResponse]:
    created = await service.record_performance(user, payload)
    return ApiSuccess(
        data=created,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.put(
    "/performance/{record_id}",
    response_model=ApiSuccess[PerformanceRecordResponse],
)
async def update_performance_record(
    record_id: UUID,
    payload: PerformanceUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: AnalyticsService = Depends(get_analytics_service),
) -> ApiSuccess[PerformanceRecordResponse]:
    updated = await service.update_performance(user, record_id, payload)
    return ApiSuccess(
        data=updated,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


class AIRecommendationsResponse(BaseModel):
    generation_source: str
    source_detail: str
    recommendations: list[RecommendationItem]


@router.post(
    "/analytics/ai-recommendations",
    response_model=ApiSuccess[AIRecommendationsResponse],
)
async def generate_ai_performance_recommendations(
    request: Request,
    business_id: UUID = Query(...),
    campaign_id: UUID | None = Query(default=None),
    include_demo: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    service: AnalyticsService = Depends(get_analytics_service),
    generator: MarketingIntelligenceGenerator = Depends(get_ai_generator),
) -> ApiSuccess[AIRecommendationsResponse]:
    dashboard = await service.get_dashboard(
        user=user,
        business_id=business_id,
        campaign_id=campaign_id,
        include_demo=include_demo,
    )
    business = await service.get_business(user=user, business_id=business_id)
    campaign_name = "All workspace campaigns"
    if campaign_id is not None:
        campaign_name = await service.get_campaign_name(user=user, campaign_id=campaign_id)

    recs, source, detail = await generator.generate_performance_recommendations(
        user_id=user.user_id,
        business=business,
        campaign_name=campaign_name,
        campaign_id=campaign_id,
        summary=dashboard.summary,
        platform_series=dashboard.platform_series,
        fallback_recommendations=dashboard.recommendations,
    )
    return ApiSuccess(
        data=AIRecommendationsResponse(
            generation_source=source,
            source_detail=detail,
            recommendations=recs,
        ),
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "/recommendations/save/{campaign_id}",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[list[RecommendationItem]],
)
async def save_campaign_recommendations(
    campaign_id: UUID,
    request: Request,
    include_demo: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    service: AnalyticsService = Depends(get_analytics_service),
) -> ApiSuccess[list[RecommendationItem]]:
    saved = await service.persist_campaign_recommendations(
        user, campaign_id, include_demo=include_demo
    )
    return ApiSuccess(
        data=saved,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
