from typing import Any
from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.repositories.supabase_client import SupabaseDataClient


class MarketingRepository:
    def __init__(self, db: SupabaseDataClient) -> None:
        self._db = db

    async def save_campaign_bundle(
        self, user: AuthenticatedUser, bundle: dict[str, Any]
    ) -> dict[str, Any]:
        result = await self._db.call_rpc_as_user(
            user=user,
            function_name="save_campaign_bundle",
            payload={"p_bundle": bundle},
        )
        if not isinstance(result, dict):
            raise TypeError("save_campaign_bundle returned an unexpected payload")
        return result

    async def list_campaigns(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> list[dict[str, Any]]:
        rows = await self._db.request_all_as_user(
            user=user,
            table="campaigns",
            params={
                "select": "*",
                "business_id": f"eq.{business_id}",
                "order": "created_at.desc,id.asc",
            },
        )
        return list(rows or [])

    async def get_campaign(
        self, user: AuthenticatedUser, campaign_id: UUID
    ) -> dict[str, Any] | None:
        rows = await self._db.request_as_user(
            user=user,
            method="GET",
            table="campaigns",
            params={"select": "*", "id": f"eq.{campaign_id}", "limit": "1"},
        )
        items = list(rows or [])
        return items[0] if items else None

    async def create_campaign(
        self, user: AuthenticatedUser, record: dict[str, Any]
    ) -> dict[str, Any]:
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="campaigns",
            json_body=record,
        )
        return list(rows or [])[0]

    async def update_campaign(
        self, user: AuthenticatedUser, campaign_id: UUID, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        safe = {k: v for k, v in updates.items() if k not in ("id", "business_id")}
        rows = await self._db.request_as_user(
            user=user,
            method="PATCH",
            table="campaigns",
            params={"id": f"eq.{campaign_id}"},
            json_body=safe,
        )
        items = list(rows or [])
        return items[0] if items else None

    async def delete_campaign(self, user: AuthenticatedUser, campaign_id: UUID) -> None:
        await self._db.request_as_user(
            user=user,
            method="DELETE",
            table="campaigns",
            params={"id": f"eq.{campaign_id}"},
        )

    async def link_campaign_products(
        self, user: AuthenticatedUser, links: list[dict[str, Any]]
    ) -> None:
        if not links:
            return
        await self._db.request_as_user(
            user=user,
            method="POST",
            table="campaign_products",
            json_body=links,
        )

    async def list_campaign_products(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> list[dict[str, Any]]:
        rows = await self._db.request_all_as_user(
            user=user,
            table="campaign_products",
            params={
                "select": "*",
                "business_id": f"eq.{business_id}",
                "order": "campaign_id.asc,product_id.asc",
            },
        )
        return list(rows or [])

    async def create_activities(
        self, user: AuthenticatedUser, records: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        if not records:
            return []
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="campaign_activities",
            json_body=records,
        )
        return list(rows or [])

    async def list_activities_for_campaigns(
        self, user: AuthenticatedUser, campaign_ids: list[str]
    ) -> list[dict[str, Any]]:
        if not campaign_ids:
            return []
        in_clause = ",".join(campaign_ids)
        rows = await self._db.request_all_as_user(
            user=user,
            table="campaign_activities",
            params={
                "select": "*",
                "campaign_id": f"in.({in_clause})",
                "order": "scheduled_date.asc,id.asc",
            },
        )
        return list(rows or [])

    async def create_segments(
        self, user: AuthenticatedUser, records: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        if not records:
            return []
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="customer_segments",
            json_body=records,
        )
        return list(rows or [])

    async def list_segments(
        self, user: AuthenticatedUser, business_id: UUID
    ) -> list[dict[str, Any]]:
        rows = await self._db.request_all_as_user(
            user=user,
            table="customer_segments",
            params={
                "select": "*",
                "business_id": f"eq.{business_id}",
                "order": "created_at.desc,id.asc",
            },
        )
        return list(rows or [])

    async def create_contents(
        self, user: AuthenticatedUser, records: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        if not records:
            return []
        rows = await self._db.request_as_user(
            user=user,
            method="POST",
            table="generated_contents",
            json_body=records,
        )
        return list(rows or [])

    async def list_contents(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "*",
            "business_id": f"eq.{business_id}",
            "order": "created_at.desc,id.asc",
        }
        if campaign_id is not None:
            params["campaign_id"] = f"eq.{campaign_id}"
        rows = await self._db.request_all_as_user(
            user=user,
            table="generated_contents",
            params=params,
        )
        return list(rows or [])
