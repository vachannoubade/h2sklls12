from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.ai.generator import MarketingIntelligenceGenerator
from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import get_request_id
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.marketing import (
    CampaignGenerateRequest,
    CampaignPlanPreview,
    CampaignResponse,
    CampaignSaveRequest,
    CampaignUpdateRequest,
    ContentGenerateRequest,
    ContentPreviewResponse,
    ContentSaveRequest,
    CustomerSegmentResponse,
    GeneratedContentResponse,
)
from app.services.marketing_service import MarketingService

router = APIRouter(tags=["marketing"])


def get_marketing_service(
    db: SupabaseDataClient = Depends(get_supabase_data_client),
    settings: Settings = Depends(get_settings),
) -> MarketingService:
    return MarketingService(
        business_repo=BusinessRepository(db),
        product_repo=ProductRepository(db),
        marketing_repo=MarketingRepository(db),
        generator=MarketingIntelligenceGenerator(settings),
    )


@router.post("/campaigns/generate", response_model=ApiSuccess[CampaignPlanPreview])
async def generate_campaign_preview(
    payload: CampaignGenerateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[CampaignPlanPreview]:
    preview = await service.preview_campaign(user, payload)
    return ApiSuccess(
        data=preview,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("/campaigns", response_model=ApiSuccess[list[CampaignResponse]])
async def list_campaigns(
    request: Request,
    business_id: UUID = Query(...),
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[list[CampaignResponse]]:
    items = await service.list_campaigns(user, business_id)
    return ApiSuccess(
        data=items,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "/campaigns",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[CampaignResponse],
)
async def save_campaign(
    payload: CampaignSaveRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[CampaignResponse]:
    saved = await service.save_campaign(user, payload)
    return ApiSuccess(
        data=saved,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.patch("/campaigns/{campaign_id}", response_model=ApiSuccess[CampaignResponse])
async def update_campaign(
    campaign_id: UUID,
    payload: CampaignUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[CampaignResponse]:
    updated = await service.update_campaign(user, campaign_id, payload)
    return ApiSuccess(
        data=updated,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.delete("/campaigns/{campaign_id}", response_model=ApiSuccess[dict[str, str]])
async def delete_campaign(
    campaign_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[dict[str, str]]:
    await service.delete_campaign(user, campaign_id)
    return ApiSuccess(
        data={"deleted_campaign_id": str(campaign_id)},
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("/customer-segments", response_model=ApiSuccess[list[CustomerSegmentResponse]])
async def list_customer_segments(
    request: Request,
    business_id: UUID = Query(...),
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[list[CustomerSegmentResponse]]:
    items = await service.list_segments(user, business_id)
    return ApiSuccess(
        data=items,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post("/contents/generate", response_model=ApiSuccess[ContentPreviewResponse])
async def generate_content_preview(
    payload: ContentGenerateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[ContentPreviewResponse]:
    preview = await service.generate_content(user, payload)
    return ApiSuccess(
        data=preview,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("/contents", response_model=ApiSuccess[list[GeneratedContentResponse]])
async def list_saved_contents(
    request: Request,
    business_id: UUID = Query(...),
    campaign_id: UUID | None = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[list[GeneratedContentResponse]]:
    items = await service.list_contents(user, business_id, campaign_id)
    return ApiSuccess(
        data=items,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "/contents",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[GeneratedContentResponse],
)
async def save_content(
    payload: ContentSaveRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: MarketingService = Depends(get_marketing_service),
) -> ApiSuccess[GeneratedContentResponse]:
    saved = await service.save_content(user, payload)
    return ApiSuccess(
        data=saved,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
