from typing import Any

import httpx

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.middleware.error_handlers import AppError


class SupabaseDataClient:
    """User-scoped Supabase PostgREST client.

    Always forwards the authenticated user's Bearer token alongside the public
    publishable key so PostgreSQL Row Level Security remains enforced on every
    CRUD operation. Never uses a service_role key.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def is_configured(self) -> bool:
        return self._settings.supabase_configured

    def _user_headers(self, user: AuthenticatedUser) -> dict[str, str]:
        if not self._settings.supabase_configured:
            raise AppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Supabase connection is not configured yet.",
                status_code=503,
            )
        return {
            "apikey": self._settings.supabase_publishable_key.strip(),
            "Authorization": f"Bearer {user.raw_token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    async def check_health(self) -> tuple[str, str]:
        if not self._settings.supabase_configured:
            return (
                "unconfigured",
                "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env to connect.",
            )
        url = f"{self._settings.supabase_base_url}/auth/v1/health"
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                response = await client.get(
                    url,
                    headers={"apikey": self._settings.supabase_publishable_key.strip()},
                )
            if response.status_code < 500:
                return ("connected", "Supabase Auth endpoint responded normally.")
            return ("unreachable", f"Supabase health returned HTTP {response.status_code}.")
        except httpx.HTTPError:
            return ("unreachable", "Unable to reach configured Supabase project endpoint.")

    async def request_as_user(
        self,
        user: AuthenticatedUser,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        url = f"{self._settings.supabase_base_url}/rest/v1/{table}"
        headers = self._user_headers(user)
        headers["Prefer"] = "return=representation"
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.request(
                method=method,
                url=url,
                headers=headers,
                params=params,
                json=json_body,
            )
        if response.status_code >= 400:
            raise AppError(
                code="DATABASE_REQUEST_FAILED",
                message="Database request could not be completed.",
                status_code=502 if response.status_code >= 500 else response.status_code,
            )
        if not response.content:
            return None
        return response.json()
