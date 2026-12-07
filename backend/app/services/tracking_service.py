from __future__ import annotations

import hashlib
import re
import secrets
from asyncio import gather
from datetime import UTC, datetime
from urllib.parse import urlparse
from uuid import UUID

from app.analytics.contracts import safe_percentage
from app.auth.verifier import AuthenticatedUser
from app.config.settings import Settings
from app.middleware.error_handlers import AppError
from app.repositories.business_repo import BusinessRepository
from app.repositories.marketing_repo import MarketingRepository
from app.repositories.offers_repo import OffersRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.tracking_repo import TrackingRepository
from app.schemas.tracking import (
    CampaignLinkCreateRequest,
    CampaignLinkResponse,
    CampaignLinkUpdateRequest,
    PublicEventCreateRequest,
    PublicEventRecordResponse,
    PublicPromoPageResponse,
    RedemptionCreateRequest,
    RedemptionResponse,
    TrackingFunnelSummary,
)

_EPHEMERAL_SALT = secrets.token_hex(32)
_BOT_UA_PATTERN = re.compile(
    r"(bot|crawler|spider|headless|scrapy|curl/|wget/|python-requests|go-http-client|lighthouse)",
    re.IGNORECASE,
)

ATTRIBUTION_DISCLOSURE = (
    "First-party link visits, CTA clicks (such as WhatsApp or Call buttons), and inquiry intents "
    "measure customer interest only. Completed sales are counted ONLY when explicitly confirmed "
    "by the business owner as a redemption record."
)


def _slugify_prefix(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    prefix = cleaned[:20].strip("-") or "offer"
    if prefix.startswith("demo"):
        prefix = "promo-" + prefix
    return prefix


def _extract_safe_domain(raw_referrer: str) -> str:
    cleaned = raw_referrer.strip()
    if not cleaned:
        return ""
    if "://" in cleaned:
        parsed = urlparse(cleaned)
        host = (parsed.hostname or "").lower()
    else:
        host = cleaned.split("/")[0].lower()
    host = re.sub(r"[^a-z0-9.-]", "", host)
    return host[:120]


class TrackingService:
    def __init__(
        self,
        settings: Settings,
        business_repo: BusinessRepository,
        marketing_repo: MarketingRepository,
        product_repo: ProductRepository,
        offers_repo: OffersRepository,
        tracking_repo: TrackingRepository,
    ) -> None:
        self._settings = settings
        self._businesses = business_repo
        self._marketing = marketing_repo
        self._products = product_repo
        self._offers = offers_repo
        self._tracking = tracking_repo

    def _compute_dedupe_hash(
        self,
        *,
        slug: str,
        event_type: str,
        visitor_session_id: str,
        client_ip_hint: str,
    ) -> str:
        """Compute a privacy-safe, non-reversible hourly deduplication digest.

        Raw IP addresses are never stored in PostgreSQL.
        """
        salt = self._settings.tracking_hash_salt.get_secret_value().strip() or _EPHEMERAL_SALT
        hour_bucket = datetime.now(UTC).strftime("%Y-%m-%dT%H")
        raw = f"{salt}|{slug}|{event_type}|{visitor_session_id}|{client_ip_hint}|{hour_bucket}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:48]

    async def create_link(
        self, user: AuthenticatedUser, req: CampaignLinkCreateRequest
    ) -> CampaignLinkResponse:
        business, campaign = await gather(
            self._businesses.get_by_id(user, req.business_id),
            self._marketing.get_campaign(user, req.campaign_id),
        )
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found or inaccessible.",
                status_code=404,
            )
        if not campaign or str(campaign["business_id"]) != str(req.business_id):
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Selected campaign does not belong to this business.",
                status_code=404,
            )

        if req.offer_id is not None:
            offers = await self._offers.list_offers(user, req.business_id, req.campaign_id)
            if not any(str(o["id"]) == str(req.offer_id) for o in offers):
                raise AppError(
                    code="OFFER_NOT_FOUND",
                    message="Selected offer does not belong to this campaign.",
                    status_code=400,
                )

        slug = req.custom_slug or f"{_slugify_prefix(req.headline)}-{secrets.token_hex(3)}"
        row = await self._tracking.create_link(
            user=user,
            record={
                "business_id": str(req.business_id),
                "campaign_id": str(req.campaign_id),
                "offer_id": str(req.offer_id) if req.offer_id else None,
                "slug": slug,
                "channel": req.channel.strip(),
                "headline": req.headline.strip(),
                "description": req.description.strip(),
                "cta_label": req.cta_label.strip(),
                "cta_type": req.cta_type,
                "destination_url": req.destination_url.strip(),
                "promo_code": req.promo_code.strip().upper(),
                "is_active": True,
                "expires_at": req.expires_at.isoformat() if req.expires_at else None,
            },
        )
        return CampaignLinkResponse.model_validate(row)

    async def update_link(
        self,
        user: AuthenticatedUser,
        link_id: UUID,
        req: CampaignLinkUpdateRequest,
    ) -> CampaignLinkResponse:
        updates = req.model_dump(exclude_unset=True)
        if not updates:
            raise AppError(
                code="EMPTY_UPDATE",
                message="Modify at least one link field before saving.",
                status_code=400,
            )
        if "promo_code" in updates and isinstance(updates["promo_code"], str):
            updates["promo_code"] = updates["promo_code"].strip().upper()
        updated = await self._tracking.update_link(user, link_id, updates)
        if not updated:
            raise AppError(
                code="LINK_NOT_FOUND",
                message="Campaign tracking link not found or inaccessible.",
                status_code=404,
            )
        return CampaignLinkResponse.model_validate(updated)

    async def delete_link(self, user: AuthenticatedUser, link_id: UUID) -> None:
        link = await self._tracking.get_link(user, link_id)
        if not link:
            raise AppError(
                code="LINK_NOT_FOUND",
                message="Campaign tracking link not found or inaccessible.",
                status_code=404,
            )
        await self._tracking.delete_link(user, link_id)

    async def record_redemption(
        self, user: AuthenticatedUser, req: RedemptionCreateRequest
    ) -> RedemptionResponse:
        business, campaign = await gather(
            self._businesses.get_by_id(user, req.business_id),
            self._marketing.get_campaign(user, req.campaign_id),
        )
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found or inaccessible.",
                status_code=404,
            )
        if not campaign or str(campaign["business_id"]) != str(req.business_id):
            raise AppError(
                code="CAMPAIGN_NOT_FOUND",
                message="Selected campaign does not belong to this business.",
                status_code=404,
            )

        unit_cost_snapshot = req.unit_cost_snapshot_paise or 0
        if req.product_id is not None:
            product = await self._products.get_by_id(user, req.product_id)
            if not product or str(product["business_id"]) != str(req.business_id):
                raise AppError(
                    code="PRODUCT_NOT_FOUND",
                    message="Selected product does not belong to this business.",
                    status_code=400,
                )
            if req.unit_cost_snapshot_paise is None:
                unit_cost_snapshot = int(product["variable_cost_paise"])

        if req.link_id is not None:
            link = await self._tracking.get_link(user, req.link_id)
            if not link or str(link["business_id"]) != str(req.business_id):
                raise AppError(
                    code="LINK_NOT_FOUND",
                    message="Selected tracking link does not belong to this business.",
                    status_code=400,
                )

        row = await self._tracking.create_redemption(
            user=user,
            record={
                "business_id": str(req.business_id),
                "campaign_id": str(req.campaign_id),
                "link_id": str(req.link_id) if req.link_id else None,
                "product_id": str(req.product_id) if req.product_id else None,
                "quantity": req.quantity,
                "sale_amount_paise": req.sale_amount_paise,
                "unit_cost_snapshot_paise": unit_cost_snapshot,
                "redemption_code": req.redemption_code.strip().upper(),
                "notes": req.notes.strip(),
                "data_source": req.data_source,
            },
        )
        return RedemptionResponse.model_validate(row)

    async def get_funnel_summary(
        self,
        user: AuthenticatedUser,
        business_id: UUID,
        campaign_id: UUID | None = None,
        include_demo: bool = False,
    ) -> TrackingFunnelSummary:
        business = await self._businesses.get_by_id(user, business_id)
        if not business:
            raise AppError(
                code="BUSINESS_NOT_FOUND",
                message="Business workspace not found.",
                status_code=404,
            )

        links_raw, events_raw, redemptions_raw = await gather(
            self._tracking.list_links(user, business_id, campaign_id),
            self._tracking.list_events(user, business_id, campaign_id),
            self._tracking.list_redemptions(user, business_id, campaign_id),
        )

        selected_events = (
            events_raw
            if include_demo
            else [e for e in events_raw if e.get("data_source") != "demo"]
        )
        demo_redemptions = [r for r in redemptions_raw if r.get("data_source") == "demo"]
        selected_redemptions = (
            redemptions_raw
            if include_demo
            else [r for r in redemptions_raw if r.get("data_source") != "demo"]
        )
        excluded_demo_redemptions = 0 if include_demo else len(demo_redemptions)

        per_link_counts: dict[str, dict[str, int]] = {}
        total_visits = 0
        total_cta_clicks = 0
        total_inquiries = 0

        for ev in selected_events:
            lid = str(ev["link_id"])
            bucket = per_link_counts.setdefault(
                lid,
                {
                    "page_visits": 0,
                    "cta_clicks": 0,
                    "inquiry_intents": 0,
                    "confirmed_redemptions": 0,
                    "confirmed_revenue_paise": 0,
                },
            )
            ev_type = str(ev.get("event_type") or "")
            if ev_type == "page_visit":
                bucket["page_visits"] += 1
                total_visits += 1
            elif ev_type == "cta_click":
                bucket["cta_clicks"] += 1
                total_cta_clicks += 1
            elif ev_type == "inquiry_intent":
                bucket["inquiry_intents"] += 1
                total_inquiries += 1

        total_redemptions = 0
        total_units = 0
        total_revenue = 0
        total_var_cost = 0

        for red in selected_redemptions:
            qty = int(red.get("quantity") or 1)
            sale_paise = int(red.get("sale_amount_paise") or 0)
            unit_cost = int(red.get("unit_cost_snapshot_paise") or 0)
            total_redemptions += 1
            total_units += qty
            total_revenue += sale_paise
            total_var_cost += unit_cost * qty
            lid_opt = red.get("link_id")
            if lid_opt:
                bucket = per_link_counts.setdefault(
                    str(lid_opt),
                    {
                        "page_visits": 0,
                        "cta_clicks": 0,
                        "inquiry_intents": 0,
                        "confirmed_redemptions": 0,
                        "confirmed_revenue_paise": 0,
                    },
                )
                bucket["confirmed_redemptions"] += 1
                bucket["confirmed_revenue_paise"] += sale_paise

        enriched_links = [
            CampaignLinkResponse.model_validate(
                {
                    **link,
                    **per_link_counts.get(str(link["id"]), {}),
                }
            )
            for link in links_raw
        ]

        return TrackingFunnelSummary(
            business_id=business_id,
            campaign_id=campaign_id,
            active_links_count=sum(1 for lnk in enriched_links if lnk.is_active),
            page_visits=total_visits,
            cta_clicks=total_cta_clicks,
            inquiry_intents=total_inquiries,
            confirmed_redemptions=total_redemptions,
            confirmed_units_sold=total_units,
            confirmed_revenue_paise=total_revenue,
            confirmed_variable_cost_paise=total_var_cost,
            confirmed_contribution_paise=total_revenue - total_var_cost,
            visit_to_cta_pct=safe_percentage(total_cta_clicks, total_visits),
            cta_to_redemption_pct=safe_percentage(total_redemptions, total_cta_clicks),
            visit_to_redemption_pct=safe_percentage(total_redemptions, total_visits),
            data_scope="include_demo" if include_demo else "genuine_only",
            excluded_demo_redemptions=excluded_demo_redemptions,
            attribution_disclosure=ATTRIBUTION_DISCLOSURE,
            links=enriched_links,
            recent_redemptions=[
                RedemptionResponse.model_validate(r) for r in selected_redemptions[:50]
            ],
        )

    async def get_public_promo(self, slug: str) -> PublicPromoPageResponse:
        cleaned = slug.strip().lower()
        if not re.match(r"^[a-z0-9][a-z0-9-]{3,47}$", cleaned):
            raise AppError(
                code="PROMO_NOT_FOUND",
                message="Promotional offer page not found.",
                status_code=404,
            )
        data = await self._tracking.get_public_promo_page(cleaned)
        if not data:
            raise AppError(
                code="PROMO_NOT_FOUND",
                message="This promotional offer link is unavailable or has expired.",
                status_code=404,
            )
        return PublicPromoPageResponse.model_validate(data)

    async def record_public_event(
        self,
        *,
        slug: str,
        req: PublicEventCreateRequest,
        user_agent: str,
        client_ip_hint: str,
    ) -> PublicEventRecordResponse:
        cleaned = slug.strip().lower()
        if not re.match(r"^[a-z0-9][a-z0-9-]{3,47}$", cleaned):
            raise AppError(
                code="PROMO_NOT_FOUND",
                message="Promotional offer link not found.",
                status_code=404,
            )

        if user_agent and _BOT_UA_PATTERN.search(user_agent):
            return PublicEventRecordResponse(
                recorded=False,
                deduplicated=True,
                event_type=req.event_type,
                note="Automated user agent excluded from customer event metrics.",
            )

        dedupe_hash = self._compute_dedupe_hash(
            slug=cleaned,
            event_type=req.event_type,
            visitor_session_id=req.visitor_session_id,
            client_ip_hint=client_ip_hint,
        )
        res = await self._tracking.record_public_event(
            slug=cleaned,
            event_type=req.event_type,
            dedupe_hash=dedupe_hash,
            referrer_domain=_extract_safe_domain(req.referrer_domain),
        )
        recorded = bool(res.get("recorded"))
        deduplicated = bool(res.get("deduplicated"))
        note = (
            "Event recorded as customer interest (not a confirmed sale)."
            if recorded
            else "Duplicate event within the current deduplication window ignored."
        )
        return PublicEventRecordResponse(
            recorded=recorded,
            deduplicated=deduplicated,
            event_type=req.event_type,
            note=note,
        )
