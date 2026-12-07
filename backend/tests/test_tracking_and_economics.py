from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import jwt
import pytest

from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.domain.campaign_economics import calculate_campaign_contribution_economics
from app.main import create_app
from app.middleware.error_handlers import AppError
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client

SECRET = "tracking-and-economics-test-secret-32-bytes"
ISSUER = "https://example.supabase.co/auth/v1"
OWNER_A = "11111111-2222-3333-4444-555555555555"
OWNER_B = "99999999-8888-7777-6666-555555555555"


def _jwt(sub: str = OWNER_A) -> str:
    return jwt.encode(
        {
            "sub": sub,
            "email": "owner@marketmate.in",
            "role": "authenticated",
            "aud": "authenticated",
            "iss": ISSUER,
            "exp": datetime.now(UTC) + timedelta(minutes=30),
        },
        SECRET,
        algorithm="HS256",
    )


class TrackingInMemorySupabase(SupabaseDataClient):
    def __init__(self, settings: Settings) -> None:
        super().__init__(settings)
        self.tables: dict[str, list[dict[str, Any]]] = {
            "businesses": [],
            "products": [],
            "campaigns": [],
            "offers": [],
            "campaign_links": [],
            "campaign_events": [],
            "campaign_redemptions": [],
        }

    def _owned_biz(self, uid: str) -> set[str]:
        return {b["id"] for b in self.tables["businesses"] if b["owner_id"] == uid}

    async def request_as_user(
        self,
        user: AuthenticatedUser,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        now = datetime.now(UTC).isoformat()
        params = params or {}
        uid = user.user_id
        owned_biz = self._owned_biz(uid)

        if method == "POST":
            items = json_body if isinstance(json_body, list) else [json_body or {}]
            inserted: list[dict[str, Any]] = []
            for raw in items:
                row = dict(raw)
                row.setdefault("id", str(uuid4()))
                row.setdefault("created_at", now)
                if table in ("businesses", "products", "campaigns", "campaign_links"):
                    row.setdefault("updated_at", now)
                if table == "campaign_redemptions":
                    row.setdefault("redeemed_at", now)
                if table == "campaign_links":
                    if any(x["slug"] == row["slug"] for x in self.tables["campaign_links"]):
                        raise AppError(
                            code="DUPLICATE_RECORD",
                            message="Slug already exists.",
                            status_code=409,
                        )
                self.tables[table].append(row)
                inserted.append(row)
            return inserted

        def visible(r: dict[str, Any]) -> bool:
            if table == "businesses":
                return r["owner_id"] == uid
            return r.get("business_id") in owned_biz

        def matches(r: dict[str, Any]) -> bool:
            if not visible(r):
                return False
            for k, v in params.items():
                if k in ("select", "order", "limit", "offset"):
                    continue
                if v.startswith("eq.") and str(r.get(k)) != v[3:]:
                    return False
            return True

        if method == "GET":
            rows = [r for r in self.tables[table] if matches(r)]
            offset = int(params.get("offset", "0"))
            limit = int(params.get("limit", "1000"))
            return rows[offset : offset + limit]

        if method == "PATCH":
            updated = []
            for r in self.tables[table]:
                if matches(r):
                    r.update(json_body or {})
                    r["updated_at"] = now
                    updated.append(r)
            return updated

        if method == "DELETE":
            kept = []
            deleted = []
            for r in self.tables[table]:
                if matches(r):
                    deleted.append(r)
                else:
                    kept.append(r)
            self.tables[table] = kept
            return deleted
        return []

    async def call_public_rpc(self, function_name: str, payload: dict[str, Any]) -> Any:
        if function_name == "get_public_promo_page":
            slug = str(payload.get("p_slug", "")).strip().lower()
            link = next(
                (x for x in self.tables["campaign_links"] if x["slug"] == slug and x["is_active"]),
                None,
            )
            if not link:
                return None
            biz = next(b for b in self.tables["businesses"] if b["id"] == link["business_id"])
            camp = next(c for c in self.tables["campaigns"] if c["id"] == link["campaign_id"])
            return {
                "slug": link["slug"],
                "channel": link["channel"],
                "headline": link["headline"],
                "description": link["description"],
                "cta_label": link["cta_label"],
                "cta_type": link["cta_type"],
                "destination_url": link["destination_url"],
                "promo_code": link["promo_code"],
                "expires_at": link.get("expires_at"),
                "business_name": biz["name"],
                "business_industry": biz["industry"],
                "business_location": biz["location"],
                "campaign_name": camp["name"],
                "offer": None,
            }

        if function_name == "record_public_campaign_event":
            slug = str(payload.get("p_slug", "")).strip().lower()
            event_type = str(payload.get("p_event_type", ""))
            dedupe_hash = str(payload.get("p_dedupe_hash", ""))
            link = next(
                (x for x in self.tables["campaign_links"] if x["slug"] == slug and x["is_active"]),
                None,
            )
            if not link:
                raise AppError(code="RECORD_NOT_FOUND", message="Link not found", status_code=404)
            duplicate = any(
                e["link_id"] == link["id"]
                and e["event_type"] == event_type
                and e["dedupe_hash"] == dedupe_hash
                for e in self.tables["campaign_events"]
            )
            if duplicate:
                return {"recorded": False, "deduplicated": True, "event_type": event_type}
            self.tables["campaign_events"].append(
                {
                    "id": str(uuid4()),
                    "link_id": link["id"],
                    "campaign_id": link["campaign_id"],
                    "business_id": link["business_id"],
                    "event_type": event_type,
                    "dedupe_hash": dedupe_hash,
                    "referrer_domain": str(payload.get("p_referrer_domain", "")),
                    "data_source": "tracked",
                    "occurred_at": datetime.now(UTC).isoformat(),
                }
            )
            return {"recorded": True, "deduplicated": False, "event_type": event_type}

        raise AppError(code="UNKNOWN_RPC", message=function_name, status_code=404)


def test_campaign_contribution_profit_and_breakeven_math() -> None:
    # Cold Coffee ₹120 (12000p), variable cost ₹45 (4500p), 10% off -> ₹108 (10800p),
    # unit contribution = ₹63 (6300p), ad spend ₹2,000 (200000p):
    # break-even units = ceil(200000 / 6300) = ceil(31.746) = 32 units.
    res = calculate_campaign_contribution_economics(
        selling_price_paise=12000,
        variable_cost_paise=4500,
        discount_basis_points=1000,
        ad_spend_paise=200000,
        expected_units_sold=40,
    )
    assert res.offer_price_paise == 10800
    assert res.unit_contribution_paise == 6300
    assert res.break_even_units == 32
    assert res.break_even_revenue_paise == 32 * 10800
    assert res.total_contribution_paise == 40 * 6300
    assert res.net_contribution_profit_paise == 40 * 6300 - 200000
    assert res.profit_status == "profitable"

    # Below break-even (20 units) -> net_loss
    loss = calculate_campaign_contribution_economics(
        selling_price_paise=12000,
        variable_cost_paise=4500,
        discount_basis_points=1000,
        ad_spend_paise=200000,
        expected_units_sold=20,
    )
    assert loss.profit_status == "net_loss"
    assert loss.net_contribution_profit_paise < 0
    assert loss.break_even_units == 32

    # Unviable unit margin (70% off -> ₹36 < ₹45 cost) -> break_even_units is None
    unviable = calculate_campaign_contribution_economics(
        selling_price_paise=12000,
        variable_cost_paise=4500,
        discount_basis_points=7000,
        ad_spend_paise=200000,
        expected_units_sold=100,
    )
    assert unviable.profit_status == "unviable_unit_margin"
    assert unviable.break_even_units is None


@pytest.mark.asyncio
async def test_first_party_tracking_dedupe_bot_filter_redemptions_and_rls() -> None:
    settings = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_publishable_key="pub-test",
        supabase_jwt_secret=SECRET,
        supabase_jwt_issuer=ISSUER,
        rate_limit_enabled=False,
    )
    fake_db = TrackingInMemorySupabase(settings)
    biz_id = str(uuid4())
    prod_id = str(uuid4())
    camp_id = str(uuid4())
    now = datetime.now(UTC).isoformat()

    fake_db.tables["businesses"].append(
        {
            "id": biz_id,
            "owner_id": OWNER_A,
            "name": "Kothrud Brew",
            "industry": "Cafe",
            "location": "Pune",
            "created_at": now,
            "updated_at": now,
        }
    )
    fake_db.tables["products"].append(
        {
            "id": prod_id,
            "business_id": biz_id,
            "name": "Cold Coffee",
            "selling_price_paise": 12000,
            "variable_cost_paise": 4500,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
    )
    fake_db.tables["campaigns"].append(
        {
            "id": camp_id,
            "business_id": biz_id,
            "name": "Afternoon Coffee Drive",
            "status": "active",
            "created_at": now,
            "updated_at": now,
        }
    )

    app = create_app(settings)
    app.dependency_overrides[get_supabase_data_client] = lambda: fake_db
    headers_a = {"Authorization": f"Bearer {_jwt(OWNER_A)}"}
    headers_b = {"Authorization": f"Bearer {_jwt(OWNER_B)}"}

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Reject javascript: XSS destination URL
        xss_res = await client.post(
            "/api/tracking/links",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "campaign_id": camp_id,
                "channel": "Instagram Bio",
                "headline": "Evening Cold Coffee Special",
                "destination_url": "javascript:alert(1)",
            },
        )
        assert xss_res.status_code == 422

        # 2. Create valid tracking link
        create_res = await client.post(
            "/api/tracking/links",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "campaign_id": camp_id,
                "custom_slug": "kothrud-coffee-10",
                "channel": "QR Poster",
                "headline": "10% Off Afternoon Cold Coffee",
                "description": "Show at counter between 2 PM and 6 PM.",
                "cta_label": "Chat on WhatsApp",
                "cta_type": "whatsapp",
                "destination_url": "https://wa.me/919999999999",
                "promo_code": "brew10",
            },
        )
        assert create_res.status_code == 201
        link = create_res.json()["data"]
        assert link["slug"] == "kothrud-coffee-10"
        assert link["promo_code"] == "BREW10"

        # 3. Public promotional page returns ONLY public fields (no variable_cost, no owner_id)
        promo_res = await client.get("/api/public/promo/kothrud-coffee-10")
        assert promo_res.status_code == 200
        promo_data = promo_res.json()["data"]
        assert promo_data["business_name"] == "Kothrud Brew"
        assert "variable_cost_paise" not in promo_data
        assert "owner_id" not in promo_data

        # 4. Record page visit -> second identical visit in same session is deduplicated
        ev1 = await client.post(
            "/api/public/promo/kothrud-coffee-10/events",
            headers={"User-Agent": "Mozilla/5.0 Chrome/130.0"},
            json={
                "event_type": "page_visit",
                "visitor_session_id": "visitor_session_1001",
                "referrer_domain": "https://instagram.com/reel/abc",
            },
        )
        assert ev1.status_code == 200
        assert ev1.json()["data"]["recorded"] is True
        assert ev1.json()["data"]["deduplicated"] is False

        ev1_dup = await client.post(
            "/api/public/promo/kothrud-coffee-10/events",
            headers={"User-Agent": "Mozilla/5.0 Chrome/130.0"},
            json={
                "event_type": "page_visit",
                "visitor_session_id": "visitor_session_1001",
                "referrer_domain": "instagram.com",
            },
        )
        assert ev1_dup.status_code == 200
        assert ev1_dup.json()["data"]["recorded"] is False
        assert ev1_dup.json()["data"]["deduplicated"] is True

        # 5. Bot UA is excluded
        bot_ev = await client.post(
            "/api/public/promo/kothrud-coffee-10/events",
            headers={"User-Agent": "curl/8.4.0"},
            json={
                "event_type": "page_visit",
                "visitor_session_id": "bot_session_9999",
                "referrer_domain": "",
            },
        )
        assert bot_ev.status_code == 200
        assert bot_ev.json()["data"]["recorded"] is False

        # 6. CTA click does NOT count as a confirmed sale!
        cta_ev = await client.post(
            "/api/public/promo/kothrud-coffee-10/events",
            headers={"User-Agent": "Mozilla/5.0 Mobile Safari"},
            json={
                "event_type": "cta_click",
                "visitor_session_id": "visitor_session_1001",
                "referrer_domain": "",
            },
        )
        assert cta_ev.status_code == 200
        assert cta_ev.json()["data"]["recorded"] is True

        pre_redemption_summary = await client.get(
            f"/api/tracking/summary?business_id={biz_id}", headers=headers_a
        )
        pre_data = pre_redemption_summary.json()["data"]
        assert pre_data["page_visits"] == 1
        assert pre_data["cta_clicks"] == 1
        assert pre_data["confirmed_redemptions"] == 0
        assert pre_data["confirmed_revenue_paise"] == 0

        # 7. Owner explicitly confirms a completed sale (auto-snapshots product variable cost!)
        red_res = await client.post(
            "/api/tracking/redemptions",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "campaign_id": camp_id,
                "link_id": link["id"],
                "product_id": prod_id,
                "quantity": 2,
                "sale_amount_paise": 21600,
                "redemption_code": "BREW10",
                "notes": "Paid via UPI at counter",
            },
        )
        assert red_res.status_code == 201
        red = red_res.json()["data"]
        assert red["unit_cost_snapshot_paise"] == 4500

        post_summary = await client.get(
            f"/api/tracking/summary?business_id={biz_id}", headers=headers_a
        )
        post_data = post_summary.json()["data"]
        assert post_data["confirmed_redemptions"] == 1
        assert post_data["confirmed_units_sold"] == 2
        assert post_data["confirmed_revenue_paise"] == 21600
        assert post_data["confirmed_variable_cost_paise"] == 9000
        assert post_data["confirmed_contribution_paise"] == 12600
        assert post_data["cta_to_redemption_pct"] == 100.0

        # 8. Cross-user isolation: Owner B gets 404 on Owner A's tracking summary & link deletion
        b_sum = await client.get(
            f"/api/tracking/summary?business_id={biz_id}", headers=headers_b
        )
        assert b_sum.status_code == 404
        b_del = await client.delete(f"/api/tracking/links/{link['id']}", headers=headers_b)
        assert b_del.status_code == 404

        # 9. Authenticated campaign economics endpoint works via product_id
        econ_res = await client.post(
            "/api/offers/campaign-economics",
            headers=headers_a,
            json={
                "product_id": prod_id,
                "discount_basis_points": 1000,
                "ad_spend_paise": 200000,
                "expected_units_sold": 40,
            },
        )
        assert econ_res.status_code == 200
        assert econ_res.json()["data"]["break_even_units"] == 32


@pytest.mark.asyncio
async def test_public_demo_endpoints_are_isolated_and_explicitly_labelled() -> None:
    settings = Settings(_env_file=None, rate_limit_enabled=False, gemini_api_key="")
    app = create_app(settings)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        ws = await client.get("/api/public/demo/workspace")
        assert ws.status_code == 200
        data = ws.json()["data"]
        assert data["is_demo"] is True
        assert data["data_source"] == "demo"
        assert data["offer_simulation"]["final_price_paise"] == 10800
        assert data["campaign_economics"]["break_even_units"] == 32

        promo = await client.get("/api/public/promo/demo-monsoon-cold-coffee")
        assert promo.status_code == 200
        assert promo.json()["data"]["is_demo"] is True

        ev = await client.post(
            "/api/public/promo/demo-monsoon-cold-coffee/events",
            json={
                "event_type": "cta_click",
                "visitor_session_id": "demo_visitor_0001",
                "referrer_domain": "",
            },
        )
        assert ev.status_code == 200
        assert "sandbox preview" in ev.json()["data"]["note"]
