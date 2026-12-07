from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.auth.dependencies import get_current_user
from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import get_request_id
from app.repositories.business_repo import BusinessRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client
from app.schemas.common import ApiSuccess, ResponseMeta
from app.schemas.product import (
    ProductCreateRequest,
    ProductResponse,
    ProductUpdateRequest,
)
from app.services.product_service import ProductService

router = APIRouter(prefix="/products", tags=["products"])


def get_product_service(
    db: SupabaseDataClient = Depends(get_supabase_data_client),
) -> ProductService:
    return ProductService(ProductRepository(db), BusinessRepository(db))


@router.get("", response_model=ApiSuccess[list[ProductResponse]])
async def list_products(
    request: Request,
    business_id: UUID = Query(..., description="Owned business ID"),
    active_only: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    service: ProductService = Depends(get_product_service),
) -> ApiSuccess[list[ProductResponse]]:
    items = await service.list_products(
        user=user, business_id=business_id, active_only=active_only
    )
    return ApiSuccess(
        data=items,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiSuccess[ProductResponse],
)
async def create_product(
    payload: ProductCreateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: ProductService = Depends(get_product_service),
) -> ApiSuccess[ProductResponse]:
    created = await service.create_product(user, payload)
    return ApiSuccess(
        data=created,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.put("/{product_id}", response_model=ApiSuccess[ProductResponse])
async def update_product(
    product_id: UUID,
    payload: ProductUpdateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: ProductService = Depends(get_product_service),
) -> ApiSuccess[ProductResponse]:
    updated = await service.update_product(user, product_id, payload)
    return ApiSuccess(
        data=updated,
        meta=ResponseMeta(request_id=get_request_id(request)),
    )


@router.delete("/{product_id}", response_model=ApiSuccess[dict[str, str]])
async def delete_product(
    product_id: UUID,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user),
    service: ProductService = Depends(get_product_service),
) -> ApiSuccess[dict[str, str]]:
    await service.delete_product(user, product_id)
    return ApiSuccess(
        data={"deleted_id": str(product_id)},
        meta=ResponseMeta(request_id=get_request_id(request)),
    )
