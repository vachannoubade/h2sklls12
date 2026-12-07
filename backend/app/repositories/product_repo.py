from typing import Any
from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.repositories.supabase_client import SupabaseDataClient


class ProductRepository:
    def __init__(self, data_client: SupabaseDataClient) -> None:
        self._db = data_client

    async def list_for_business(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        active_only: bool = False,
    ) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "*",
            "business_id": f"eq.{business_id}",
            "order": "created_at.desc",
        }
        if active_only:
            params["is_active"] = "eq.true"

        rows = await self._db.request_as_user(
            user=user,
            method="GET",
            table="products",
            params=params,
        )
        return list(rows or [])

    async def get_by_id(
        self, user: AuthenticatedUser, product_id: UUID
    ) -> dict[str, Any] | None:
        rows = await self._db.request_as_user(
            user=user,
            method="GET",
            table="products",
            params={
                "select": "*",
                "id": f"eq.{product_id}",
                "limit": "1",
            },
        )
        items = list(rows or [])
        return items[0] if items else None

    async def create(
        self, user: AuthenticatedUser, record: dict[str, Any]
    ) -> dict[str, Any]:
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="products",
            json_body=record,
        )
        items = list(rows or [])
        return items[0]

    async def update(
        self, user: AuthenticatedUser, product_id: UUID, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        safe_updates = {k: v for k, v in updates.items() if k not in ("id", "business_id")}
        rows = await self._db.request_as_user(
            user=user,
            method="PATCH",
            table="products",
            params={"id": f"eq.{product_id}"},
            json_body=safe_updates,
        )
        items = list(rows or [])
        return items[0] if items else None

    async def delete(self, user: AuthenticatedUser, product_id: UUID) -> bool:
        rows = await self._db.request_as_user(
            user=user,
            method="DELETE",
            table="products",
            params={"id": f"eq.{product_id}"},
        )
        items = list(rows or [])
        return len(items) > 0
