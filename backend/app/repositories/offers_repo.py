from typing import Any
from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.repositories.supabase_client import SupabaseDataClient


class OffersRepository:
    def __init__(self, db: SupabaseDataClient) -> None:
        self._db = db

    async def create_offer(self, user: AuthenticatedUser, record: dict[str, Any]) -> dict[str, Any]:
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="offers",
            json_body=record,
        )
        return list(rows or [])[0]

    async def list_offers(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "*",
            "business_id": f"eq.{business_id}",
            "order": "created_at.desc",
        }
        if campaign_id is not None:
            params["campaign_id"] = f"eq.{campaign_id}"
        rows = await self._db.request_as_user(
            user=user,
            method="GET",
            table="offers",
            params=params,
        )
        return list(rows or [])
