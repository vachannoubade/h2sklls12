from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import Depends, Request

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings, get_settings
from app.middleware.error_handlers import AppError

PAGE_SIZE = 100
MAX_PAGES = 100


@dataclass(frozen=True)
class SupabaseHealthProbe:
    """Structured result of a live Supabase probe.

    The classification deliberately separates transport, credential, schema and
    authenticated-write readiness. An HTTP 401/403 must never be reported as
    proof that the schema is ready.
    """

    connectivity: str
    schema_status: str
    schema_ready: bool | None
    schema_version: str | None
    authenticated_crud: str
    detail: str


class SupabaseDataClient:
    """User-scoped Supabase PostgREST client backed by one pooled AsyncClient.

    Always forwards the authenticated user's Bearer token alongside the public
    publishable key so PostgreSQL Row Level Security remains enforced on every
    CRUD operation. Never uses a service_role key and never stores a user token
    on the shared client.
    """

    def __init__(
        self,
        settings: Settings,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._settings = settings
        self._http_client = http_client
        self._owns_client = http_client is None

    @property
    def is_configured(self) -> bool:
        return self._settings.supabase_configured

    def _ensure_client(self) -> httpx.AsyncClient:
        if self._http_client is None:
            self._http_client = httpx.AsyncClient(
                timeout=httpx.Timeout(connect=5.0, read=10.0, write=10.0, pool=5.0),
                limits=httpx.Limits(
                    max_connections=40,
                    max_keepalive_connections=20,
                    keepalive_expiry=30.0,
                ),
                headers={"Accept": "application/json"},
            )
        return self._http_client

    async def aclose(self) -> None:
        if self._owns_client and self._http_client is not None:
            await self._http_client.aclose()
            self._http_client = None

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

    async def check_health(
        self,
        user: AuthenticatedUser | None = None,
    ) -> SupabaseHealthProbe:
        if not self._settings.supabase_configured:
            return SupabaseHealthProbe(
                connectivity="unconfigured",
                schema_status="unconfigured",
                schema_ready=None,
                schema_version=None,
                authenticated_crud="unconfigured",
                detail=(
                    "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env "
                    "to connect."
                ),
            )

        client = self._ensure_client()
        auth_url = f"{self._settings.supabase_base_url}/auth/v1/health"
        status_url = f"{self._settings.supabase_base_url}/rest/v1/rpc/marketmate_schema_status"
        headers = {"apikey": self._settings.supabase_publishable_key.strip()}

        auth_res: httpx.Response | None = None
        status_res: httpx.Response | None = None
        transport_error: str | None = None
        try:
            auth_res, status_res = await _gather_responses(
                client.get(auth_url, headers=headers),
                client.post(status_url, headers=headers, json={}),
            )
        except httpx.HTTPError as exc:
            transport_error = type(exc).__name__

        if transport_error is not None:
            return SupabaseHealthProbe(
                connectivity="unreachable",
                schema_status="unknown",
                schema_ready=None,
                schema_version=None,
                authenticated_crud="unconfigured",
                detail=(
                    "Unable to reach the configured Supabase project endpoint "
                    f"({transport_error}). Check the project URL and network access."
                ),
            )

        if auth_res is None or status_res is None:
            return SupabaseHealthProbe(
                connectivity="unreachable",
                schema_status="unknown",
                schema_ready=None,
                schema_version=None,
                authenticated_crud="unconfigured",
                detail="Supabase health probe returned an empty response.",
            )

        if auth_res.status_code in (401, 403):
            return SupabaseHealthProbe(
                connectivity="invalid_credentials",
                schema_status="unknown",
                schema_ready=None,
                schema_version=None,
                authenticated_crud="unconfigured",
                detail=(
                    f"Supabase Auth rejected the configured publishable key with HTTP "
                    f"{auth_res.status_code}. Replace the key in backend/.env."
                ),
            )
        if auth_res.status_code >= 500:
            return SupabaseHealthProbe(
                connectivity="unreachable",
                schema_status="unknown",
                schema_ready=None,
                schema_version=None,
                authenticated_crud="unconfigured",
                detail=f"Supabase Auth is unavailable (HTTP {auth_res.status_code}).",
            )
        if auth_res.status_code != 200:
            return SupabaseHealthProbe(
                connectivity="unreachable",
                schema_status="unknown",
                schema_ready=None,
                schema_version=None,
                authenticated_crud="unconfigured",
                detail=f"Unexpected Supabase Auth health response (HTTP {auth_res.status_code}).",
            )

        schema_ready, schema_version, schema_detail = self._classify_schema_probe(status_res)
        schema_status = (
            "ready"
            if schema_ready
            else ("incomplete" if schema_ready is False else "unverified")
        )

        authenticated_crud = "unverified"
        auth_detail = (
            "Schema probe accepted, but no authenticated data operation has been "
            "verified for this request."
        )
        if user is not None:
            crud_status, crud_detail = await self._probe_authenticated_read(user)
            authenticated_crud = crud_status
            auth_detail = crud_detail

        return SupabaseHealthProbe(
            connectivity="connected",
            schema_status=schema_status,
            schema_ready=schema_ready,
            schema_version=schema_version,
            authenticated_crud=authenticated_crud,
            detail=f"{schema_detail} {auth_detail}",
        )

    def _classify_schema_probe(
        self, response: httpx.Response
    ) -> tuple[bool | None, str | None, str]:
        if response.status_code == 200:
            try:
                payload = response.json()
            except ValueError:
                return (
                    None,
                    None,
                    "Schema readiness probe returned a non-JSON response.",
                )
            if not isinstance(payload, dict):
                return None, None, "Schema readiness probe returned an unexpected payload."
            tables = payload.get("tables")
            if not isinstance(tables, dict) or not tables:
                return (
                    None,
                    payload.get("schema_version") if isinstance(payload, dict) else None,
                    "Schema readiness probe did not report any application tables.",
                )
            missing = [
                name
                for name, info in tables.items()
                if not isinstance(info, dict) or not info.get("present")
            ]
            no_rls = [
                name
                for name, info in tables.items()
                if isinstance(info, dict) and info.get("present") and not info.get("rls_enabled")
            ]
            version = payload.get("schema_version")
            if missing:
                return (
                    False,
                    version if isinstance(version, str) else None,
                    "Tables missing: " + ", ".join(sorted(missing)) + ".",
                )
            if no_rls:
                return (
                    False,
                    version if isinstance(version, str) else None,
                    "Row Level Security is not enabled on: " + ", ".join(sorted(no_rls)) + ".",
                )
            return (
                True,
                version if isinstance(version, str) else None,
                f"All {len(tables)} application tables exist with RLS enabled.",
            )

        if response.status_code in (401, 403):
            return (
                None,
                None,
                (
                    "The schema status function rejected the publishable key "
                    f"(HTTP {response.status_code}); this is NOT proof of schema readiness."
                ),
            )
        if response.status_code == 404:
            text = response.text
            if "PGRST202" in text or "PGRST205" in text:
                return (
                    False,
                    None,
                    (
                        "The database schema or Stage 07 status function is missing. "
                        "Run supabase/migrations/0001_initial_schema.sql, "
                        "0002_rls_and_grants.sql and 0003_atomic_campaign_bundle.sql."
                    ),
                )
        return (
            None,
            None,
            f"Schema readiness probe returned HTTP {response.status_code}.",
        )

    async def _probe_authenticated_read(
        self, user: AuthenticatedUser
    ) -> tuple[str, str]:
        url = f"{self._settings.supabase_base_url}/rest/v1/businesses"
        headers = self._user_headers(user)
        try:
            response = await self._ensure_client().get(
                url,
                headers=headers,
                params={"select": "id", "limit": "1"},
            )
        except httpx.HTTPError:
            return (
                "failed",
                "Authenticated database probe could not reach Supabase.",
            )
        if response.status_code == 200:
            return (
                "verified",
                "Authenticated RLS-scoped read succeeded.",
            )
        if response.status_code in (401, 403):
            return (
                "failed",
                f"Authenticated probe was rejected with HTTP {response.status_code}.",
            )
        if response.status_code == 404 and "PGRST205" in response.text:
            return "failed", "Authenticated probe could not find the businesses table."
        return (
            "failed",
            f"Authenticated probe failed with HTTP {response.status_code}.",
        )

    async def request_as_user(
        self,
        user: AuthenticatedUser,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        response = await self._send_as_user(
            user=user,
            method=method,
            table=table,
            params=params,
            json_body=json_body,
        )
        if not response.content:
            return None
        return response.json()

    async def request_all_as_user(
        self,
        user: AuthenticatedUser,
        table: str,
        params: dict[str, str] | None = None,
        page_size: int = PAGE_SIZE,
    ) -> list[dict[str, Any]]:
        """Fetch every row using bounded PostgREST pagination.

        Supabase caps a single Data API response (default 1000 rows). Callers get
        complete datasets instead of silently truncated analytics/list views.
        """
        if page_size < 1 or page_size > 1000:
            raise ValueError("page_size must be between 1 and 1000")

        base_params = dict(params or {})
        rows: list[dict[str, Any]] = []
        offset = 0
        for _ in range(MAX_PAGES):
            page_params = {**base_params, "limit": str(page_size), "offset": str(offset)}
            chunk = await self.request_as_user(
                user=user,
                method="GET",
                table=table,
                params=page_params,
            )
            items = list(chunk or [])
            rows.extend(items)
            if len(items) < page_size:
                return rows
            offset += len(items)
        raise AppError(
            code="RESULT_SET_TOO_LARGE",
            message=(
                "This dataset exceeds the safe pagination limit. Narrow the date "
                "range or export the data before retrying."
            ),
            status_code=413,
        )

    async def call_rpc_as_user(
        self,
        user: AuthenticatedUser,
        function_name: str,
        payload: dict[str, Any],
    ) -> Any:
        url = f"{self._settings.supabase_base_url}/rest/v1/rpc/{function_name}"
        headers = self._user_headers(user)
        headers["Prefer"] = "return=representation"
        try:
            response = await self._ensure_client().post(url, headers=headers, json=payload)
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

    async def call_public_rpc(
        self,
        function_name: str,
        payload: dict[str, Any],
    ) -> Any:
        """Invoke a tightly scoped public SECURITY DEFINER RPC using the publishable key only.

        Used exclusively for public promotional landing page lookup and privacy-safe
        first-party tracking event ingestion. Never uses service_role and never accesses
        private user tables directly.
        """
        if not self._settings.supabase_configured:
            raise AppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Supabase connection is not configured yet.",
                status_code=503,
            )
        url = f"{self._settings.supabase_base_url}/rest/v1/rpc/{function_name}"
        pub_key = self._settings.supabase_publishable_key.strip()
        headers = {
            "apikey": pub_key,
            "Authorization": f"Bearer {pub_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        try:
            response = await self._ensure_client().post(url, headers=headers, json=payload)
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

    async def _send_as_user(
        self,
        user: AuthenticatedUser,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> httpx.Response:
        url = f"{self._settings.supabase_base_url}/rest/v1/{table}"
        headers = self._user_headers(user)
        headers["Prefer"] = "return=representation"
        try:
            response = await self._ensure_client().request(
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
        return response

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

        if pg_code in ("PGRST202", "PGRST205"):
            raise AppError(
                code="SCHEMA_MIGRATION_REQUIRED",
                message=(
                    "Database schema is incomplete. Run "
                    "supabase/migrations/0001_initial_schema.sql, "
                    "0002_rls_and_grants.sql and 0003_atomic_campaign_bundle.sql "
                    "in the Supabase SQL Editor."
                ),
                status_code=503,
            )
        if pg_code == "P0002":
            raise AppError(
                code="RECORD_NOT_FOUND",
                message=pg_msg or "The requested record does not exist or is inaccessible.",
                status_code=404,
            )
        if pg_code == "22023":
            raise AppError(
                code="VALIDATION_ERROR",
                message=pg_msg or "The submitted values are not valid for this operation.",
                status_code=422,
            )
        if pg_code == "22P02":
            raise AppError(
                code="VALIDATION_ERROR",
                message="One or more submitted identifiers are malformed.",
                status_code=422,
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
        if pg_code == "23502":
            raise AppError(
                code="VALIDATION_ERROR",
                message="A required database field cannot be empty.",
                status_code=422,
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


async def _gather_responses(
    first: Any, second: Any
) -> tuple[httpx.Response, httpx.Response]:
    import asyncio

    return await asyncio.gather(first, second)


def get_supabase_data_client(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> SupabaseDataClient:
    """Return the application-scoped pooled client.

    The client object is shared for connection reuse, but every request still
    receives its own Authorization header built from the caller's verified token.
    """
    existing = getattr(request.app.state, "supabase_client", None)
    if existing is None:
        existing = SupabaseDataClient(settings)
        request.app.state.supabase_client = existing
    return existing
