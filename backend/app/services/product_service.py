from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import AppError
from app.repositories.business_repo import BusinessRepository
from app.repositories.product_repo import ProductRepository
from app.schemas.product import (
    ProductCreateRequest,
    ProductResponse,
    ProductUpdateRequest,
)


class ProductService:
    def __init__(
        self,
        product_repo: ProductRepository,
        business_repo: BusinessRepository,
    ) -> None:
        self._products = product_repo
        self._businesses = business_repo

    async def _require_owned_business(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> None:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found or inaccessible.",
                status_code=404,
            )

    async def list_products(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        active_only: bool = False,
    ) -> list[ProductResponse]:
        await self._require_owned_business(user, business_id)
        rows = await self._products.list_for_business(
            user=user, business_id=business_id, active_only=active_only
        )
        return [ProductResponse.from_record(row) for row in rows]

    async def create_product(
        self, user: AuthenticatedUser, payload: ProductCreateRequest
    ) -> ProductResponse:
        await self._require_owned_business(user, payload.business_id)
        record = payload.model_dump(mode="json")
        created = await self._products.create(user, record)
        return ProductResponse.from_record(created)

    async def update_product(
        self,
        user: AuthenticatedUser,
        product_id: UUID,
        payload: ProductUpdateRequest,
    ) -> ProductResponse:
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            raise AppError(
                code="EMPTY_UPDATE",
                message="Please modify at least one product field before saving.",
                status_code=400,
            )
        updated = await self._products.update(user, product_id, updates)
        if not updated:
            raise AppError(
                code="PRODUCT_NOT_FOUND",
                message="Product not found or you do not have permission to update it.",
                status_code=404,
            )
        return ProductResponse.from_record(updated)

    async def delete_product(self, user: AuthenticatedUser, product_id: UUID) -> None:
        deleted = await self._products.delete(user, product_id)
        if not deleted:
            raise AppError(
                code="PRODUCT_NOT_FOUND",
                message="Product not found or you do not have permission to delete it.",
                status_code=404,
            )
