from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.domain.campaign_economics import calculate_campaign_contribution_economics
from app.middleware.error_handlers import AppError, get_request_id
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.offers_repo import OffersRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.offers import (
    OfferResponse,
    OfferSaveRequest,
    OfferSimulateRequest,
    OfferSimulationResponse,
)
from app.schemas.tracking import CampaignEconomicsRequest, CampaignEconomicsResponse
from app.services.offers_service import OffersService

router = APIRouter(prefix="/offers", tags=["offers"])


def get_offers_service(
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> OffersService:
    return OffersService(
        business_repo=BusinessRepository(db),
        product_repo=ProductRepository(db),
        marketing_repo=MarketingRepository(db),
        offers_repo=OffersRepository(db),
    )


@router.post("/simulate", response_model=ApiSuccess[OfferSimulationResponse])
async def simulate_offer(
    payload: OfferSimulateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: OffersService = Depends(get_offers_service),
) -> ApiSuccess[OfferSimulationResponse]:
    result = await service.simulate_offer(user, payload)
    return ApiSuccess(
        data=result,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post("/campaign-economics", response_model=ApiSuccess[CampaignEconomicsResponse])
async def calculate_campaign_economics(
    payload: CampaignEconomicsRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> ApiSuccess[CampaignEconomicsResponse]:
    selling_price = payload.selling_price_paise
    variable_cost = payload.variable_cost_paise

    if payload.product_id is not None:
        product = await ProductRepository(db).get_by_id(user, payload.product_id)
        if not product:
            raise AppError(
                code="PRODUCT_NOT_FOUND",
                message="Selected product not found or inaccessible.",
                status_code=404,
            )
        if selling_price is None:
            selling_price = int(product["selling_price_paise"])
        if variable_cost is None:
            variable_cost = int(product["variable_cost_paise"])

    if selling_price is None or variable_cost is None:
        raise AppError(
            code="MISSING_PRODUCT_PRICING",
            message="Provide a product_id or both selling_price_paise and variable_cost_paise.",
            status_code=422,
        )

    result = calculate_campaign_contribution_economics(
        selling_price_paise=selling_price,
        variable_cost_paise=variable_cost,
        discount_basis_points=payload.discount_basis_points,
        ad_spend_paise=payload.ad_spend_paise,
        expected_units_sold=payload.expected_units_sold,
    )
    return ApiSuccess(
        data=CampaignEconomicsResponse.model_validate(result, from_attributes=True),
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("", response_model=ApiSuccess[list[OfferResponse]])
async def list_offers(
    request: Request,
    business_id: UUID = Query(...),
    campaign_id: UUID | None = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    service: OffersService = Depends(get_offers_service),
) -> ApiSuccess[list[OfferResponse]]:
    items = await service.list_offers(user, business_id, campaign_id)
    return ApiSuccess(
        data=items,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[OfferResponse],
)
async def save_offer(
    payload: OfferSaveRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: OffersService = Depends(get_offers_service),
) -> ApiSuccess[OfferResponse]:
    saved = await service.save_offer(user, payload)
    return ApiSuccess(
        data=saved,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
