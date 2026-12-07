from uuid import UUID

from fastapi import APIRouter, Depends, Request, status

from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import get_request_id
from app.repositories.business_repo import BusinessRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.business import (
    BusinessCreateRequest,
    BusinessResponse,
    BusinessUpdateRequest,
)
from app.schemas.common import ApiSuccess, ResponseMeta
from app.services.business_service import BusinessService

router = APIRouter(prefix="/businesses", tags=["businesses"])


def get_business_service(
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> BusinessService:
    return BusinessService(BusinessRepository(db))


@router.get("", response_model=ApiSuccess[list[BusinessResponse]])
async def list_businesses(
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: BusinessService = Depends(get_business_service),
) -> ApiSuccess[list[BusinessResponse]]:
    items = await service.list_businesses(user)
    return ApiSuccess(
        data=items,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[BusinessResponse],
)
async def create_business(
    payload: BusinessCreateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: BusinessService = Depends(get_business_service),
) -> ApiSuccess[BusinessResponse]:
    created = await service.create_business(user, payload)
    return ApiSuccess(
        data=created,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.get("/{business_id}", response_model=ApiSuccess[BusinessResponse])
async def get_business(
    business_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: BusinessService = Depends(get_business_service),
) -> ApiSuccess[BusinessResponse]:
    business = await service.get_business(user, business_id)
    return ApiSuccess(
        data=business,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.put("/{business_id}", response_model=ApiSuccess[BusinessResponse])
async def update_business(
    business_id: UUID,
    payload: BusinessUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: BusinessService = Depends(get_business_service),
) -> ApiSuccess[BusinessResponse]:
    updated = await service.update_business(user, business_id, payload)
    return ApiSuccess(
        data=updated,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.delete("/{business_id}", response_model=ApiSuccess[dict[str, str]])
async def delete_business(
    business_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: BusinessService = Depends(get_business_service),
) -> ApiSuccess[dict[str, str]]:
    await service.delete_business(user, business_id)
    return ApiSuccess(
        data={"deleted_business_id": str(business_id)},
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
