from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import get_request_id
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.offers_repo import OffersRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.repositories.tracking_repo import TrackingRepository
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.tracking import (
    CampaignLinkCreateRequest,
    CampaignLinkResponse,
    CampaignLinkUpdateRequest,
    RedemptionCreateRequest,
    RedemptionResponse,
    TrackingFunnelSummary,
)
from app.services.tracking_service import TrackingService

router = APIRouter(prefix="/tracking", tags=["tracking"])


def get_tracking_service(
    settings: Settings = Depends(get_settings),
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> TrackingService:
    return TrackingService(
        settings=settings,
        business_repo=BusinessRepository(db),
        marketing_repo=MarketingRepository(db),
        product_repo=ProductRepository(db),
        offers_repo=OffersRepository(db),
        tracking_repo=TrackingRepository(db),
    )


@router.post(
    "/links",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[CampaignLinkResponse],
)
async def create_tracking_link(
    payload: CampaignLinkCreateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[CampaignLinkResponse]:
    created = await service.create_link(user, payload)
    return ApiSuccess(
        data=created,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.patch("/links/{link_id}", response_model=ApiSuccess[CampaignLinkResponse])
async def update_tracking_link(
    link_id: UUID,
    payload: CampaignLinkUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[CampaignLinkResponse]:
    updated = await service.update_link(user, link_id, payload)
    return ApiSuccess(
        data=updated,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.delete("/links/{link_id}", response_model=ApiSuccess[dict[str, str]])
async def delete_tracking_link(
    link_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[dict[str, str]]:
    await service.delete_link(user, link_id)
    return ApiSuccess(
        data={"deleted_link_id": str(link_id)},
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "/redemptions",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[RedemptionResponse],
)
async def create_redemption(
    payload: RedemptionCreateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[RedemptionResponse]:
    created = await service.record_redemption(user, payload)
    return ApiSuccess(
        data=created,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("/summary", response_model=ApiSuccess[TrackingFunnelSummary])
async def get_tracking_summary(
    request: Request,
    business_id: UUID = Query(...),
    campaign_id: UUID | None = Query(default=None),
    include_demo: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    service: TrackingService = Depends(get_tracking_service),
) -> ApiSuccess[TrackingFunnelSummary]:
    summary = await service.get_funnel_summary(
        user=user,
        business_id=business_id,
        campaign_id=campaign_id,
        include_demo=include_demo,
    )
    return ApiSuccess(
        data=summary,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
