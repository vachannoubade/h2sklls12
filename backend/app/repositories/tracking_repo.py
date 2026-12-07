from __future__ import annotations

from typing import Any
from uuid import UUID

from app.auth.verifier import AuthenticatedUser
from app.repositories.supabase_client import SupabaseDataClient


class TrackingRepository:
    def __init__(self, client: SupabaseDataClient) -> None:
        self._client = client

    async def create_link(
        self, user: AuthenticatedUser, record: dict[str, Any]
    ) -> dict[str, Any]:
        rows = await self._client.request_as_user(
            user=user,
            method="POST",
            table="campaign_links",
            json_body=record,
        )
        return dict(rows[0])

    async def list_links(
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
        return await self._client.request_all_as_user(
            user=user,
            table="campaign_links",
            params=params,
        )

    async def get_link(
        self, user: AuthenticatedUser, link_id: UUID
    ) -> dict[str, Any] | None:
        rows = await self._client.request_as_user(
            user=user,
            method="GET",
            table="campaign_links",
            params={"select": "*", "id": f"eq.{link_id}", "limit": "1"},
        )
        return dict(rows[0]) if rows else None

    async def update_link(
        self,
        user: AuthenticatedUser,
        link_id: UUID,
        updates: dict[str, Any],
    ) -> dict[str, Any] | None:
        rows = await self._client.request_as_user(
            user=user,
            method="PATCH",
            table="campaign_links",
            params={"id": f"eq.{link_id}"},
            json_body=updates,
        )
        return dict(rows[0]) if rows else None

    async def delete_link(self, user: AuthenticatedUser, link_id: UUID) -> None:
        await self._client.request_as_user(
            user=user,
            method="DELETE",
            table="campaign_links",
            params={"id": f"eq.{link_id}"},
        )

    async def list_events(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "id,link_id,campaign_id,event_type,referrer_domain,data_source,occurred_at",
            "business_id": f"eq.{business_id}",
            "order": "occurred_at.desc,id.asc",
        }
        if campaign_id is not None:
            params["campaign_id"] = f"eq.{campaign_id}"
        return await self._client.request_all_as_user(
            user=user,
            table="campaign_events",
            params=params,
        )

    async def create_redemption(
        self, user: AuthenticatedUser, record: dict[str, Any]
    ) -> dict[str, Any]:
        rows = await self._client.request_as_user(
            user=user,
            method="POST",
            table="campaign_redemptions",
            json_body=record,
        )
        return dict(rows[0])

    async def list_redemptions(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "*",
            "business_id": f"eq.{business_id}",
            "order": "redeemed_at.desc,id.asc",
        }
        if campaign_id is not None:
            params["campaign_id"] = f"eq.{campaign_id}"
        return await self._client.request_all_as_user(
            user=user,
            table="campaign_redemptions",
            params=params,
        )

    async def get_public_promo_page(self, slug: str) -> dict[str, Any] | None:
        result = await self._client.call_public_rpc(
            function_name="get_public_promo_page",
            payload={"p_slug": slug},
        )
        if not result or not isinstance(result, dict):
            return None
        return result

    async def record_public_event(
        self,
        *,
        slug: str,
        event_type: str,
        dedupe_hash: str,
        referrer_domain: str,
    ) -> dict[str, Any]:
        result = await self._client.call_public_rpc(
            function_name="record_public_campaign_event",
            payload={
                "p_slug": slug,
                "p_event_type": event_type,
                "p_dedupe_hash": dedupe_hash,
                "p_referrer_domain": referrer_domain,
            },
        )
        return dict(result) if isinstance(result, dict) else {"recorded": False, "deduplicated": False}
