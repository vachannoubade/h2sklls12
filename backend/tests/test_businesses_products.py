from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import jwt
import pytest

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.main import create_app
from app.middleware.error_handlers import AppError
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client

TEST_SECRET = "stage01-unit-test-jwt-secret-minimum-32-bytes"
ISSUER = "https://kqfcinsdtruxbtnyepwf.supabase.co/auth/v1"
USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"


def _token_for(user_id: str, email: str = "owner@shop.in") -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": user_id,
            "email": email,
            "role": "authenticated",
            "aud": "authenticated",
            "iss": ISSUER,
            "exp": now + timedelta(minutes=30),
        },
        TEST_SECRET,
        algorithm="HS256",
    )


class InMemoryRLSDataClient(SupabaseDataClient):
    """Simulates Supabase PostgREST + RLS ownership enforcement in tests."""

    def __init__(self, settings: Settings, migration_missing: bool = False) -> None:
        super().__init__(settings)
        self.migration_missing = migration_missing
        self.businesses: dict[str, dict[str, Any]] = {}
        self.products: dict[str, dict[str, Any]] = {}
        self.recorded_tokens: list[str] = []

    async def request_as_user(
        self,
        user: AuthenticatedUser,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        self.recorded_tokens.append(user.raw_token)
        if self.migration_missing:
            raise AppError(
                code="SCHEMA_MIGRATION_REQUIRED",
                message="Database tables are not initialized yet.",
                status_code=503,
            )

        now_iso = datetime.now(UTC).isoformat()
        params = params or {}

        if table == "businesses":
            if method == "GET":
                rows = [
                    b for b in self.businesses.values() if b["owner_id"] == user.user_id
                ]
                if "id" in params:
                    target_id = params["id"].removeprefix("eq.")
                    rows = [b for b in rows if b["id"] == target_id]
                return rows

            if method == "POST":
                assert isinstance(json_body, dict)
                if json_body.get("owner_id") != user.user_id:
                    raise AppError(code="FORBIDDEN", message="RLS violation", status_code=403)
                biz_id = str(uuid4())
                row = {
                    "id": biz_id,
                    "owner_id": user.user_id,
                    "name": json_body["name"],
                    "industry": json_body["industry"],
                    "description": json_body.get("description", ""),
                    "location": json_body.get("location", ""),
                    "target_geography": json_body.get("target_geography", ""),
                    "business_goal": json_body.get("business_goal", ""),
                    "marketing_budget_paise": json_body.get("marketing_budget_paise", 0),
                    "preferred_language": json_body.get("preferred_language", "en"),
                    "created_at": now_iso,
                    "updated_at": now_iso,
                }
                self.businesses[biz_id] = row
                return [row]

            if method == "PATCH":
                assert isinstance(json_body, dict)
                target_id = params["id"].removeprefix("eq.")
                existing = self.businesses.get(target_id)
                if not existing or existing["owner_id"] != user.user_id:
                    return []
                updated = {**existing, **json_body, "updated_at": now_iso}
                self.businesses[target_id] = updated
                return [updated]

        if table == "products":
            owned_biz_ids = {
                b["id"] for b in self.businesses.values() if b["owner_id"] == user.user_id
            }
            if method == "GET":
                rows = [
                    p for p in self.products.values() if p["business_id"] in owned_biz_ids
                ]
                if "business_id" in params:
                    target_biz = params["business_id"].removeprefix("eq.")
                    rows = [p for p in rows if p["business_id"] == target_biz]
                if "is_active" in params and params["is_active"] == "eq.true":
                    rows = [p for p in rows if p["is_active"]]
                return rows

            if method == "POST":
                assert isinstance(json_body, dict)
                biz_id = str(json_body["business_id"])
                if biz_id not in owned_biz_ids:
                    raise AppError(code="FORBIDDEN", message="RLS violation", status_code=403)
                prod_id = str(uuid4())
                row = {
                    "id": prod_id,
                    "business_id": biz_id,
                    "name": json_body["name"],
                    "description": json_body.get("description", ""),
                    "category": json_body.get("category", ""),
                    "selling_price_paise": json_body["selling_price_paise"],
                    "variable_cost_paise": json_body["variable_cost_paise"],
                    "is_active": json_body.get("is_active", True),
                    "created_at": now_iso,
                    "updated_at": now_iso,
                }
                self.products[prod_id] = row
                return [row]

            if method == "PATCH":
                assert isinstance(json_body, dict)
                target_id = params["id"].removeprefix("eq.")
                existing = self.products.get(target_id)
                if not existing or existing["business_id"] not in owned_biz_ids:
                    return []
                updated = {**existing, **json_body, "updated_at": now_iso}
                self.products[target_id] = updated
                return [updated]

            if method == "DELETE":
                target_id = params["id"].removeprefix("eq.")
                existing = self.products.get(target_id)
                if not existing or existing["business_id"] not in owned_biz_ids:
                    return []
                del self.products[target_id]
                return [existing]

        return []


def _make_test_app(migration_missing: bool = False) -> tuple[Any, InMemoryRLSDataClient]:
    settings = Settings(
        _env_file=None,
        supabase_jwt_secret=TEST_SECRET,
        supabase_jwt_issuer=ISSUER,
        supabase_jwt_audience="authenticated",
    )
    app = create_app(settings)
    fake_db = InMemoryRLSDataClient(settings, migration_missing=migration_missing)
    app.dependency_overrides[get_supabase_data_client] = lambda: fake_db
    return app, fake_db


@pytest.mark.asyncio
async def test_business_and_product_endpoints_reject_unauthenticated() -> None:
    app, _ = _make_test_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        assert (await client.get("/api/businesses")).status_code == 401
        assert (await client.post("/api/businesses", json={})).status_code == 401
        assert (await client.get(f"/api/products?business_id={uuid4()}")).status_code == 401


@pytest.mark.asyncio
async def test_business_and_product_crud_and_cross_user_isolation() -> None:
    app, fake_db = _make_test_app()
    token_a = _token_for(USER_A, "a@punechai.in")
    token_b = _token_for(USER_B, "b@othercafe.in")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Reject injected owner_id in request body
        spoof_res = await client.post(
            "/api/businesses",
            headers=headers_a,
            json={
                "owner_id": USER_B,
                "name": "Spoof Shop",
                "industry": "Retail",
            },
        )
        assert spoof_res.status_code == 422

        # Reject floating-point paise values
        float_res = await client.post(
            "/api/businesses",
            headers=headers_a,
            json={
                "name": "Pune Chai Studio",
                "industry": "Café & Bakery",
                "marketing_budget_paise": 5000.5,
            },
        )
        assert float_res.status_code == 422

        # User A creates a business profile
        create_biz = await client.post(
            "/api/businesses",
            headers=headers_a,
            json={
                "name": "  Pune Chai Studio  ",
                "industry": "Café & Bakery",
                "description": "Specialty masala chai and snacks.",
                "location": "Kothrud, Pune",
                "target_geography": "5 km radius around Kothrud",
                "business_goal": "Grow evening footfall by 25%",
                "marketing_budget_paise": 500000,
                "preferred_language": "mr",
            },
        )
        assert create_biz.status_code == 201
        biz = create_biz.json()["data"]
        biz_id = biz["id"]
        assert biz["name"] == "Pune Chai Studio"
        assert biz["owner_id"] == USER_A
        assert biz["marketing_budget_paise"] == 500000
        assert biz["preferred_language"] == "mr"
        assert token_a in fake_db.recorded_tokens

        # User B cannot view or update User A's business
        assert (await client.get(f"/api/businesses/{biz_id}", headers=headers_b)).status_code == 404
        assert (
            await client.put(
                f"/api/businesses/{biz_id}",
                headers=headers_b,
                json={"name": "Hijacked Name"},
            )
        ).status_code == 404

        # User A updates business profile
        upd_biz = await client.put(
            f"/api/businesses/{biz_id}",
            headers=headers_a,
            json={"marketing_budget_paise": 750000},
        )
        assert upd_biz.status_code == 200
        assert upd_biz.json()["data"]["marketing_budget_paise"] == 750000

        # User A creates a product (₹120.00 price, ₹45.00 variable cost -> ₹75.00 profit = 62.5%)
        create_prod = await client.post(
            "/api/products",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "name": "Signature Masala Chai Flask",
                "category": "Beverages",
                "description": "Serves 4 cups",
                "selling_price_paise": 12000,
                "variable_cost_paise": 4500,
                "is_active": True,
            },
        )
        assert create_prod.status_code == 201
        prod = create_prod.json()["data"]
        prod_id = prod["id"]
        assert prod["unit_gross_profit_paise"] == 7500
        assert prod["unit_gross_margin_pct"] == 62.5

        # User B cannot list, create, update, or delete products in User A's business
        assert (
            await client.get(f"/api/products?business_id={biz_id}", headers=headers_b)
        ).status_code == 404
        assert (
            await client.post(
                "/api/products",
                headers=headers_b,
                json={
                    "business_id": biz_id,
                    "name": "Intruder Item",
                    "selling_price_paise": 1000,
                    "variable_cost_paise": 500,
                },
            )
        ).status_code == 404
        assert (
            await client.put(
                f"/api/products/{prod_id}",
                headers=headers_b,
                json={"selling_price_paise": 9900},
            )
        ).status_code == 404
        assert (
            await client.delete(f"/api/products/{prod_id}", headers=headers_b)
        ).status_code == 404

        # User A updates & lists product, then deletes it
        upd_prod = await client.put(
            f"/api/products/{prod_id}",
            headers=headers_a,
            json={"selling_price_paise": 15000, "is_active": False},
        )
        assert upd_prod.status_code == 200
        assert upd_prod.json()["data"]["unit_gross_profit_paise"] == 10500
        assert upd_prod.json()["data"]["is_active"] is False

        list_all = await client.get(f"/api/products?business_id={biz_id}", headers=headers_a)
        assert len(list_all.json()["data"]) == 1

        list_active = await client.get(
            f"/api/products?business_id={biz_id}&active_only=true", headers=headers_a
        )
        assert len(list_active.json()["data"]) == 0

        del_res = await client.delete(f"/api/products/{prod_id}", headers=headers_a)
        assert del_res.status_code == 200
        assert del_res.json()["data"]["deleted_id"] == prod_id


@pytest.mark.asyncio
async def test_unapplied_schema_migration_returns_503_actionable_error() -> None:
    app, _ = _make_test_app(migration_missing=True)
    headers_a = {"Authorization": f"Bearer {_token_for(USER_A)}"}
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/businesses", headers=headers_a)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "SCHEMA_MIGRATION_REQUIRED"
