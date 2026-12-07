from typing import Any
from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.repositories.supabase_client import SupabaseDataClient


class AnalyticsRepository:
    def __init__(self, db: SupabaseDataClient) -> None:
        self._db = db

    async def list_performance_for_campaigns(
        self, user: AuthenticatedUser, campaign_ids: list[str]
    ) -> list[dict[str, Any]]:
        if not campaign_ids:
            return []
        in_clause = ",".join(campaign_ids)
        rows = await self._db.request_as_user(
            user=user,
            method="GET",
            table="performance_records",
            params={
                "select": "*",
                "campaign_id": f"in.({in_clause})",
                "order": "date.asc",
            },
        )
        return list(rows or [])

    async def create_performance_records(
        self, user: AuthenticatedUser, records: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        if not records:
            return []
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="performance_records",
            json_body=records,
        )
        return list(rows or [])

    async def update_performance_record(
        self, user: AuthenticatedUser, record_id: UUID, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        safe = {
            k: v for k, v in updates.items() if k not in ("id", "campaign_id", "date", "platform")
        }
        rows = await self._db.request_as_user(
            user=user,
            method="PATCH",
            table="performance_records",
            params={"id": f"eq.{record_id}"},
            json_body=safe,
        )
        items = list(rows or [])
        return items[0] if items else None

    async def create_recommendations(
        self, user: AuthenticatedUser, records: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        if not records:
            return []
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="recommendations",
            json_body=records,
        )
        return list(rows or [])
