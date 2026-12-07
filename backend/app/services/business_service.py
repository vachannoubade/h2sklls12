from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.middleware.error_handlers import AppError
from app.repositories.business_repo import BusinessRepository
from app.schemas.business import (
    BusinessCreateRequest,
    BusinessResponse,
    BusinessUpdateRequest,
)


class BusinessService:
    def __init__(self, repo: BusinessRepository) -> None:
        self._repo = repo

    async def list_businesses(self, user: AuthenticatedUser) -> list[BusinessResponse]:
        rows = await self._repo.list_for_user(user)
        return [BusinessResponse.model_validate(row) for row in rows]

    async def get_business(self, user: AuthenticatedUser, business_id: UUID) -> BusinessResponse:
        row = await self._repo.get_by_id(user, business_id)
        if not row:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )
        return BusinessResponse.model_validate(row)

    async def create_business(
        self, user: AuthenticatedUser, payload: BusinessCreateRequest
    ) -> BusinessResponse:
        created = await self._repo.create(user, payload.model_dump())
        return BusinessResponse.model_validate(created)

    async def update_business(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        payload: BusinessUpdateRequest,
    ) -> BusinessResponse:
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            raise AppError(
                code="EMPTY_UPDATE",
                message="Please modify at least one field before saving.",
                status_code=400,
            )
        updated = await self._repo.update(user, business_id, updates)
        if not updated:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found or you do not have permission to update it.",
                status_code=404,
            )
        return BusinessResponse.model_validate(updated)

    async def delete_business(self, user: AuthenticatedUser, business_id: UUID) -> None:
        deleted = await self._repo.delete(user, business_id)
        if not deleted:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found or you do not have permission to delete it.",
                status_code=404,
            )
