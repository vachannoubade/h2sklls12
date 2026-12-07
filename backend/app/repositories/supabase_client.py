from typing import Any

import httpx
from fastapi import Depends

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings, get_settings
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

    async def check_health(self) -> tuple[str, bool | None, str]:
        if not self._settings.supabase_configured:
            return (
                "unconfigured",
                None,
                "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env to connect.",
            )
        auth_url = f"{self._settings.supabase_base_url}/auth/v1/health"
        rest_url = f"{self._settings.supabase_base_url}/rest/v1/businesses"
        api_headers = {"apikey": self._settings.supabase_publishable_key.strip()}
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                auth_res = await client.get(auth_url, headers=api_headers)
                if auth_res.status_code >= 500:
                    return (
                        "unreachable",
                        None,
                        f"Supabase health returned HTTP {auth_res.status_code}.",
                    )

                rest_res = await client.get(
                    rest_url,
                    headers=api_headers,
                    params={"select": "id", "limit": "1"},
                )

            if rest_res.status_code == 404 and "PGRST205" in rest_res.text:
                return (
                    "connected",
                    False,
                    (
                        "Connected to Supabase, but SQL migrations (0001 & 0002) "
                        "have not been executed in the SQL Editor yet."
                    ),
                )
            if rest_res.status_code in (200, 401, 403):
                return (
                    "connected",
                    True,
                    "Supabase Auth and PostgreSQL RLS schema are connected and active.",
                )
            return (
                "connected",
                None,
                "Supabase Auth endpoint responded normally.",
            )
        except httpx.HTTPError:
            return ("unreachable", None, "Unable to reach configured Supabase project endpoint.")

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
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.request(
                    method=method,
                    url=url,
                    headers=headers,
                    params=params,
                    json=json_body,
                )
        except httpx.HTTPError as exc:
            raise AppError(
                code="DATABASE_UNREACHABLE",
                message="Unable to reach Supabase database right now. Please try again.",
                status_code=503,
            ) from exc

        if response.status_code >= 400:
            self._raise_mapped_error(response)

        if not response.content:
            return None
        return response.json()

    @staticmethod
    def _raise_mapped_error(response: httpx.Response) -> None:
        pg_code = ""
        pg_msg = ""
        try:
            err_body = response.json()
            if isinstance(err_body, dict):
                pg_code = str(err_body.get("code") or "")
                pg_msg = str(err_body.get("message") or "")
        except ValueError:
            pg_msg = response.text

        if pg_code == "PGRST205":
            raise AppError(
                code="SCHEMA_MIGRATION_REQUIRED",
                message=(
                    "Database tables are not initialized yet. Run "
                    "supabase/migrations/0001_initial_schema.sql and "
                    "0002_rls_and_grants.sql in the Supabase SQL Editor."
                ),
                status_code=503,
            )
        if pg_code == "42501" or response.status_code in (401, 403):
            raise AppError(
                code="FORBIDDEN",
                message="You do not have permission to access or modify this record.",
                status_code=403,
            )
        if pg_code == "23503":
            raise AppError(
                code="INVALID_REFERENCE",
                message="The referenced business or record does not exist or is inaccessible.",
                status_code=400,
            )
        if pg_code == "23505":
            raise AppError(
                code="DUPLICATE_RECORD",
                message="A matching record already exists.",
                status_code=409,
            )
        if pg_code == "23514":
            raise AppError(
                code="VALIDATION_ERROR",
                message=pg_msg or "Submitted values violate database constraints.",
                status_code=422,
            )
        raise AppError(
            code="DATABASE_REQUEST_FAILED",
            message="Database request could not be completed.",
            status_code=502 if response.status_code >= 500 else response.status_code,
        )


def get_supabase_data_client(
    settings: Settings = Depends(get_settings),
) -> SupabaseDataClient:
    return SupabaseDataClient(settings)
