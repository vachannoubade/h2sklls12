from typing import Any
from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.repositories.supabase_client import SupabaseDataClient


class BusinessRepository:
    def __init__(self, data_client: SupabaseDataClient) -> None:
        self._db = data_client

    async def list_for_user(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        rows = await self._db.request_all_as_user(
            user=user,
            table="businesses",
            params={
                "select": "*",
                "owner_id": f"eq.{user.user_id}",
                "order": "created_at.asc,id.asc",
            },
        )
        return list(rows or [])

    async def get_by_id(self, user: AuthenticatedUser, business_id: UUID) -> dict[str, Any] | None:
        rows = await self._db.request_as_user(
            user=user,
            method="GET",
            table="businesses",
            params={
                "select": "*",
                "id": f"eq.{business_id}",
                "owner_id": f"eq.{user.user_id}",
                "limit": "1",
            },
        )
        items = list(rows or [])
        return items[0] if items else None

    async def create(self, user: AuthenticatedUser, record: dict[str, Any]) -> dict[str, Any]:
        payload = {**record, "owner_id": user.user_id}
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="businesses",
            json_body=payload,
        )
        items = list(rows or [])
        return items[0]

    async def update(
        self, user: AuthenticatedUser, business_id: UUID, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        safe_updates = {k: v for k, v in updates.items() if k not in ("id", "owner_id")}
        rows = await self._db.request_as_user(
            user=user,
            method="PATCH",
            table="businesses",
            params={
                "id": f"eq.{business_id}",
                "owner_id": f"eq.{user.user_id}",
            },
            json_body=safe_updates,
        )
        items = list(rows or [])
        return items[0] if items else None

    async def delete(self, user: AuthenticatedUser, business_id: UUID) -> bool:
        rows = await self._db.request_as_user(
            user=user,
            method="DELETE",
            table="businesses",
            params={
                "id": f"eq.{business_id}",
                "owner_id": f"eq.{user.user_id}",
                "select": "id",
            },
        )
        return bool(rows)
