from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import jwt
import pytest

from app.analytics.engine import compute_analytics_bundle
from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.domain.offers import evaluate_product_offer
from app.main import create_app
from app.middleware.error_handlers import AppError
from app.repositories.supabase_client import SupabaseDataClient, get_supabase_data_client

SECRET = "final-sprint-closed-loop-jwt-secret-32-bytes"
ISSUER = "https://kqfcinsdtruxbtnyepwf.supabase.co/auth/v1"
OWNER_A = "11111111-2222-3333-4444-555555555555"
OWNER_B = "99999999-8888-7777-6666-555555555555"


def _jwt(sub: str = OWNER_A) -> str:
    return jwt.encode(
        {
            "sub": sub,
            "email": "cafe@marketmate.in",
            "role": "authenticated",
            "aud": "authenticated",
            "iss": ISSUER,
            "exp": datetime.now(UTC) + timedelta(minutes=30),
        },
        SECRET,
        algorithm="HS256",
    )


class FullInMemorySupabase(SupabaseDataClient):
    def __init__(self, settings: Settings, fail_table: str | None = None) -> None:
        super().__init__(settings)
        self.fail_table = fail_table
        self.tables: dict[str, list[dict[str, Any]]] = {
            "businesses": [],
            "products": [],
            "customer_segments": [],
            "campaigns": [],
            "campaign_products": [],
            "campaign_activities": [],
            "generated_contents": [],
            "offers": [],
            "performance_records": [],
            "recommendations": [],
        }

    def _owned_business_ids(self, uid: str) -> set[str]:
        return {b["id"] for b in self.tables["businesses"] if b["owner_id"] == uid}

    def _owned_campaign_ids(self, uid: str) -> set[str]:
        biz_ids = self._owned_business_ids(uid)
        return {c["id"] for c in self.tables["campaigns"] if c["business_id"] in biz_ids}

    async def request_as_user(
        self,
        user: AuthenticatedUser,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        if self.fail_table == table and method == "POST":
            raise AppError(code="SIMULATED_DB_FAILURE", message="Simulated failure", status_code=502)

        now = datetime.now(UTC).isoformat()
        params = params or {}
        uid = user.user_id

        if method == "POST":
            items = json_body if isinstance(json_body, list) else [json_body or {}]
            inserted: list[dict[str, Any]] = []
            for raw in items:
                row = dict(raw)
                if table != "campaign_products":
                    row.setdefault("id", str(uuid4()))
                row.setdefault("created_at", now)
                if table in ("businesses", "products", "campaigns", "performance_records"):
                    row.setdefault("updated_at", now)
                if table == "performance_records":
                    for existing in self.tables["performance_records"]:
                        if (
                            existing["campaign_id"] == row["campaign_id"]
                            and existing["date"] == row["date"]
                            and existing["platform"] == row["platform"]
                        ):
                            raise AppError(
                                code="DUPLICATE_RECORD",
                                message="Duplicate daily record",
                                status_code=409,
                            )
                self.tables[table].append(row)
                inserted.append(row)
            return inserted

        owned_biz = self._owned_business_ids(uid)
        owned_camp = self._owned_campaign_ids(uid)

        def is_visible(r: dict[str, Any]) -> bool:
            if table == "businesses":
                return r["owner_id"] == uid
            if table in (
                "products",
                "customer_segments",
                "campaigns",
                "campaign_products",
                "generated_contents",
                "offers",
            ):
                return r["business_id"] in owned_biz
            return r["campaign_id"] in owned_camp

        if method == "GET":
            rows = [r for r in self.tables[table] if is_visible(r)]
            for k, v in params.items():
                if k in ("select", "order", "limit", "offset"):
                    continue
                if v.startswith("eq."):
                    val = v.removeprefix("eq.")
                    if val in ("true", "false"):
                        rows = [r for r in rows if bool(r.get(k)) is (val == "true")]
                    else:
                        rows = [r for r in rows if str(r.get(k)) == val]
                elif v.startswith("in.(") and v.endswith(")"):
                    allowed = set(v[4:-1].split(","))
                    rows = [r for r in rows if str(r.get(k)) in allowed]
            offset = int(params.get("offset", "0"))
            limit = int(params.get("limit", "1000"))
            return rows[offset : offset + limit]

        if method == "PATCH":
            assert isinstance(json_body, dict)
            target_id = params["id"].removeprefix("eq.")
            updated_rows = []
            for idx, r in enumerate(self.tables[table]):
                if r.get("id") == target_id and is_visible(r):
                    merged = {**r, **json_body, "updated_at": now}
                    self.tables[table][idx] = merged
                    updated_rows.append(merged)
            return updated_rows

        if method == "DELETE":
            target_id = params["id"].removeprefix("eq.")
            kept = []
            deleted = []
            for r in self.tables[table]:
                if r.get("id") == target_id and is_visible(r):
                    deleted.append(r)
                else:
                    kept.append(r)
            self.tables[table] = kept
            return deleted

        return []

    async def call_rpc_as_user(
        self,
        user: AuthenticatedUser,
        function_name: str,
        payload: dict[str, Any],
    ) -> Any:
        """Emulate the PostgreSQL save_campaign_bundle transaction.

        The real function runs every insert in one transaction under RLS. This
        fake snapshots the tables, validates ownership like the SQL function and
        restores the snapshot if any child insert fails.
        """
        if function_name != "save_campaign_bundle":
            raise AppError(
                code="RPC_NOT_FOUND", message="Unknown function", status_code=404
            )
        bundle = payload["p_bundle"]
        snapshot = {name: [dict(row) for row in rows] for name, rows in self.tables.items()}
        try:
            biz_id = str(bundle["business_id"])
            business = next(
                (
                    b
                    for b in self.tables["businesses"]
                    if b["id"] == biz_id and b["owner_id"] == user.user_id
                ),
                None,
            )
            if business is None:
                raise AppError(
                    code="RECORD_NOT_FOUND", message="Business not found", status_code=404
                )

            product_ids = list(dict.fromkeys(str(pid) for pid in bundle["product_ids"]))
            owned_products = {
                p["id"]
                for p in self.tables["products"]
                if p["business_id"] == biz_id
            }
            if not product_ids or any(pid not in owned_products for pid in product_ids):
                raise AppError(
                    code="VALIDATION_ERROR",
                    message="Selected products do not belong to this business.",
                    status_code=422,
                )

            campaign_rows = await self.request_as_user(
                user=user,
                method="POST",
                table="campaigns",
                json_body={**bundle["campaign"], "business_id": biz_id},
            )
            campaign = campaign_rows[0]

            await self.request_as_user(
                user=user,
                method="POST",
                table="campaign_products",
                json_body=[
                    {
                        "campaign_id": campaign["id"],
                        "product_id": pid,
                        "business_id": biz_id,
                    }
                    for pid in product_ids
                ],
            )
            await self.request_as_user(
                user=user,
                method="POST",
                table="campaign_activities",
                json_body=[
                    {**activity, "campaign_id": campaign["id"]}
                    for activity in bundle.get("activities", [])
                ],
            )
            await self.request_as_user(
                user=user,
                method="POST",
                table="customer_segments",
                json_body=[
                    {**segment, "business_id": biz_id}
                    for segment in bundle.get("segments", [])
                ],
            )
            await self.request_as_user(
                user=user,
                method="POST",
                table="generated_contents",
                json_body=[
                    {**content, "business_id": biz_id, "campaign_id": campaign["id"]}
                    for content in bundle.get("contents", [])
                ],
            )

            activities = [
                a
                for a in self.tables["campaign_activities"]
                if a["campaign_id"] == campaign["id"]
            ]
            activities.sort(key=lambda a: (a["scheduled_date"], a.get("created_at", "")))
            return {
                "campaign": campaign,
                "product_ids": product_ids,
                "activities": activities,
            }
        except Exception:
            self.tables = snapshot
            raise


def test_smart_offers_profit_protection_math_and_edge_cases() -> None:
    # Cold coffee: ₹120 (12000p), cost ₹45 (4500p), 10% discount (1000 bps), 25% min margin (2500 bps)
    res = evaluate_product_offer(12000, 4500, 1000, 2500, "Cold Coffee")
    assert res.final_price_paise == 10800
    assert res.gross_profit_after_discount_paise == 6300
    assert res.gross_margin_after_discount_pct == 58.33
    assert res.max_breakeven_discount_basis_points == 6250
    assert res.min_safe_offer_price_paise == 6000
    assert res.max_safe_discount_basis_points == 5000
    assert res.is_safe_to_save is True
    assert len(res.suggestions) == 3

    # Loss-making 70% discount -> blocked
    loss = evaluate_product_offer(12000, 4500, 7000, 2500)
    assert loss.safety_status == "loss_making"
    assert loss.is_safe_to_save is False

    # Zero selling price & cost exceeding price -> invalid_pricing
    zero_p = evaluate_product_offer(0, 4500, 0, 2000)
    assert zero_p.safety_status == "invalid_pricing"
    assert zero_p.is_safe_to_save is False
    assert zero_p.current_gross_margin_pct is None

    # 100% target margin when cost > 0 -> unattainable
    impossible_m = evaluate_product_offer(12000, 4500, 0, 10000)
    assert impossible_m.min_safe_offer_price_paise is None
    assert impossible_m.max_safe_discount_basis_points is None
    assert impossible_m.is_safe_to_save is False

    # Zero cost with 100% target margin -> valid as long as final price >= 1 paisa
    zero_c = evaluate_product_offer(10000, 0, 1000, 10000)
    assert zero_c.is_safe_to_save is True


def test_python_analytics_safe_denominators_and_recommendations() -> None:
    # Empty records -> unavailable ratios (None), never divide by zero
    empty_sum, _, _, empty_recs = compute_analytics_bundle([])
    assert empty_sum.roas is None
    assert empty_sum.conversion_rate_pct is None
    assert empty_sum.cost_per_conversion_paise is None
    assert empty_sum.ctr_pct is None
    assert len(empty_recs) == 1

    # Positive spend + 0 conversions triggers targeting/messaging review rule
    zero_conv_sum, _, _, z_recs = compute_analytics_bundle(
        [
            {
                "date": "2026-12-01",
                "platform": "Instagram",
                "reach": 500,
                "impressions": 700,
                "engagements": 40,
                "clicks": 15,
                "conversions": 0,
                "spend_paise": 30000,
                "attributed_revenue_paise": 0,
                "data_source": "manual",
            }
        ]
    )
    assert zero_conv_sum.roas == 0.0
    assert zero_conv_sum.cost_per_conversion_paise is None
    assert any("0 conversions" in r.observation for r in z_recs)


@pytest.mark.asyncio
async def test_full_closed_loop_api_and_transactional_rollback() -> None:
    settings = Settings(
        _env_file=None,
        supabase_jwt_secret=SECRET,
        supabase_jwt_issuer=ISSUER,
        supabase_jwt_audience="authenticated",
    )
    app = create_app(settings)
    db = FullInMemorySupabase(settings)
    app.dependency_overrides[get_supabase_data_client] = lambda: db

    headers_a = {"Authorization": f"Bearer {_jwt(OWNER_A)}"}
    headers_b = {"Authorization": f"Bearer {_jwt(OWNER_B)}"}

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Seed sample café demo workspace explicitly
        seed_res = await client.post(
            "/api/demo/seed-sample-cafe",
            headers=headers_a,
            json={"confirm_sample_data": True},
        )
        assert seed_res.status_code == 201
        seeded = seed_res.json()["data"]
        biz_id = seeded["business_id"]
        prod_id = seeded["product_ids"][0]

        # 2. Generate multilingual Marathi campaign preview
        gen_res = await client.post(
            "/api/campaigns/generate",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "campaign_name": "Marathi Winter Coffee Drive",
                "product_ids": [prod_id],
                "objective": "Boost evening walk-ins",
                "budget_paise": 150000,
                "duration_days": 5,
                "preferred_platforms": ["Instagram", "WhatsApp"],
                "language": "mr",
            },
        )
        assert gen_res.status_code == 200
        preview = gen_res.json()["data"]
        assert preview["generation_source"] == "fallback_template"
        assert len(preview["activities"]) == 5
        assert len(preview["segments"]) == 3
        assert any(c["language"] == "mr" for c in preview["contents"])

        # 3. Verify the database transaction rolls the whole bundle back if a
        # child insert fails (no campaign, links, segments or content survive).
        db.fail_table = "campaign_activities"
        before_count = len(db.tables["campaigns"])
        before_links = len(db.tables["campaign_products"])
        before_segments = len(db.tables["customer_segments"])
        before_contents = len(db.tables["generated_contents"])
        fail_save = await client.post(
            "/api/campaigns",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "product_ids": [prod_id],
                "name": preview["campaign_name"],
                "objective": preview["objective"],
                "start_date": preview["start_date"],
                "end_date": preview["end_date"],
                "budget_paise": preview["budget_paise"],
                "target_audience": preview["target_audience_summary"],
                "selected_channels": preview["selected_channels"],
                "strategy": preview["strategy"],
                "status": "planned",
                "generation_source": preview["generation_source"],
                "segments": preview["segments"],
                "activities": preview["activities"],
                "contents": preview["contents"],
            },
        )
        assert fail_save.status_code == 502
        assert len(db.tables["campaigns"]) == before_count
        assert len(db.tables["campaign_products"]) == before_links
        assert len(db.tables["customer_segments"]) == before_segments
        assert len(db.tables["generated_contents"]) == before_contents
        db.fail_table = None

        # 4. Save campaign normally & mark active
        ok_save = await client.post(
            "/api/campaigns",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "product_ids": [prod_id],
                "name": preview["campaign_name"],
                "objective": preview["objective"],
                "start_date": preview["start_date"],
                "end_date": preview["end_date"],
                "budget_paise": preview["budget_paise"],
                "target_audience": preview["target_audience_summary"],
                "selected_channels": preview["selected_channels"],
                "strategy": preview["strategy"],
                "status": "planned",
                "generation_source": preview["generation_source"],
                "segments": preview["segments"],
                "activities": preview["activities"],
                "contents": preview["contents"],
            },
        )
        assert ok_save.status_code == 201
        camp_id = ok_save.json()["data"]["id"]

        act_res = await client.patch(
            f"/api/campaigns/{camp_id}",
            headers=headers_a,
            json={"status": "active"},
        )
        assert act_res.status_code == 200
        assert act_res.json()["data"]["status"] == "active"
        # Updating a campaign must return its real linked product ids, not [].
        assert act_res.json()["data"]["product_ids"] == [prod_id]

        # 5. Smart Offer: block unsafe 80% discount, allow safe 15% discount
        bad_offer = await client.post(
            "/api/offers",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "campaign_id": camp_id,
                "product_id": prod_id,
                "offer_type": "percentage_discount",
                "discount_basis_points": 8000,
                "target_min_margin_basis_points": 2000,
            },
        )
        assert bad_offer.status_code == 422

        good_offer = await client.post(
            "/api/offers",
            headers=headers_a,
            json={
                "business_id": biz_id,
                "campaign_id": camp_id,
                "product_id": prod_id,
                "offer_type": "percentage_discount",
                "discount_basis_points": 1500,
                "target_min_margin_basis_points": 2000,
            },
        )
        assert good_offer.status_code == 201
        assert good_offer.json()["data"]["final_price_paise"] == 10200
        assert good_offer.json()["data"]["gross_profit_paise"] == 5700

        # 6. Analytics dashboard: demo rows are excluded by default and only
        # appear when the caller explicitly opts in.
        manual_record = await client.post(
            "/api/performance",
            headers=headers_a,
            json={
                "campaign_id": camp_id,
                "record_date": preview["start_date"],
                "platform": "Instagram",
                "reach": 10,
                "engagements": 1,
                "clicks": 1,
                "conversions": 0,
                "spend_paise": 1000,
                "attributed_revenue_paise": 0,
            },
        )
        assert manual_record.status_code == 201

        dash_res = await client.get(
            f"/api/analytics/dashboard?business_id={biz_id}", headers=headers_a
        )
        assert dash_res.status_code == 200
        dash = dash_res.json()["data"]
        assert dash["data_scope"] == "genuine_only"
        assert dash["summary"]["record_count"] == 1
        assert dash["summary"]["demo_record_count"] == 0
        assert dash["summary"]["excluded_demo_count"] == 14
        assert dash["summary"]["included_data_sources"] == ["manual"]
        assert len(dash["daily_series"]) == 1
        assert len(dash["platform_series"]) == 1
        assert len(dash["recommendations"]) >= 1

        demo_dash = await client.get(
            f"/api/analytics/dashboard?business_id={biz_id}&include_demo=true",
            headers=headers_a,
        )
        assert demo_dash.status_code == 200
        demo_payload = demo_dash.json()["data"]
        assert demo_payload["data_scope"] == "include_demo"
        assert demo_payload["summary"]["record_count"] == 15
        assert demo_payload["summary"]["demo_record_count"] == 14
        assert demo_payload["summary"]["excluded_demo_count"] == 0
        assert demo_payload["summary"]["roas"] > 2.0
        assert len(demo_payload["daily_series"]) == 7
        assert len(demo_payload["platform_series"]) == 2

        # Nulling a NOT NULL performance metric is a client error, not a 502.
        second_record = await client.post(
            "/api/performance",
            headers=headers_a,
            json={
                "campaign_id": camp_id,
                "record_date": preview["end_date"],
                "platform": "WhatsApp",
                "reach": 5,
                "impressions": 8,
                "engagements": 1,
                "clicks": 1,
                "conversions": 0,
                "spend_paise": 500,
                "attributed_revenue_paise": 0,
            },
        )
        assert second_record.status_code == 201
        record_id = second_record.json()["data"]["id"]
        null_patch = await client.put(
            f"/api/performance/{record_id}",
            headers=headers_a,
            json={"reach": None},
        )
        assert null_patch.status_code == 422
        impressions_patch = await client.put(
            f"/api/performance/{record_id}",
            headers=headers_a,
            json={"impressions": None},
        )
        assert impressions_patch.status_code == 200
        assert impressions_patch.json()["data"]["impressions"] is None

        # User B is strictly blocked from User A's analytics, segments, and offers
        assert (
            await client.get(f"/api/analytics/dashboard?business_id={biz_id}", headers=headers_b)
        ).status_code == 404
        assert (
            await client.get(f"/api/customer-segments?business_id={biz_id}", headers=headers_b)
        ).status_code == 404
        assert (
            await client.get(f"/api/offers?business_id={biz_id}", headers=headers_b)
        ).status_code == 404
        assert (
            await client.delete(f"/api/campaigns/{camp_id}", headers=headers_b)
        ).status_code == 404
        assert (
            await client.delete(f"/api/businesses/{biz_id}", headers=headers_b)
        ).status_code == 404

        # Owner-only deletion endpoints exist for cleanup and explicit removal.
        delete_campaign = await client.delete(
            f"/api/campaigns/{camp_id}", headers=headers_a
        )
        assert delete_campaign.status_code == 200
        remaining_campaigns = await client.get(
            f"/api/campaigns?business_id={biz_id}", headers=headers_a
        )
        assert all(
            c["id"] != camp_id for c in remaining_campaigns.json()["data"]
        )
