from __future__ import annotations

import re
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

CtaType = Literal["whatsapp", "call", "visit", "website"]
PublicEventType = Literal["page_visit", "cta_click", "inquiry_intent"]
RedemptionSource = Literal["tracked", "manual", "demo"]

_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{3,47}$")
_SAFE_HTTPS_RE = re.compile(r"^https://[^\s<>\"]{4,500}$", re.IGNORECASE)
_SAFE_TEL_RE = re.compile(r"^tel:\+?[0-9\-\s]{7,20}$", re.IGNORECASE)


def _validate_safe_destination_url(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        return ""
    if _SAFE_HTTPS_RE.match(cleaned) or _SAFE_TEL_RE.match(cleaned):
        return cleaned
    raise ValueError("Destination URL must be empty, an https:// URL, or a tel: phone link.")


class CampaignLinkCreateRequest(BaseModel):
    business_id: UUID
    campaign_id: UUID
    offer_id: UUID | None = None
    custom_slug: str | None = Field(default=None, min_length=4, max_length=48)
    channel: str = Field(min_length=1, max_length=50)
    headline: str = Field(min_length=3, max_length=160)
    description: str = Field(default="", max_length=1000)
    cta_label: str = Field(default="Message on WhatsApp", min_length=2, max_length=60)
    cta_type: CtaType = "whatsapp"
    destination_url: str = Field(default="", max_length=500)
    promo_code: str = Field(default="", max_length=32)
    expires_at: datetime | None = None

    @field_validator("custom_slug")
    @classmethod
    def validate_slug(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not _SLUG_RE.match(cleaned):
            raise ValueError(
                "Slug must be 4-48 characters using lowercase letters, numbers, and hyphens."
            )
        if cleaned.startswith("demo-"):
            raise ValueError("Slugs starting with 'demo-' are reserved for public sample previews.")
        return cleaned

    @field_validator("destination_url")
    @classmethod
    def validate_dest_url(cls, value: str) -> str:
        return _validate_safe_destination_url(value)


class CampaignLinkUpdateRequest(BaseModel):
    headline: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    cta_label: str | None = Field(default=None, min_length=2, max_length=60)
    cta_type: CtaType | None = None
    destination_url: str | None = Field(default=None, max_length=500)
    promo_code: str | None = Field(default=None, max_length=32)
    is_active: bool | None = None

    @field_validator("destination_url")
    @classmethod
    def validate_dest_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_safe_destination_url(value)


class CampaignLinkResponse(BaseModel):
    id: UUID
    business_id: UUID
    campaign_id: UUID
    offer_id: UUID | None = None
    slug: str
    channel: str
    headline: str
    description: str
    cta_label: str
    cta_type: CtaType
    destination_url: str
    promo_code: str
    is_active: bool
    expires_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    page_visits: int = 0
    cta_clicks: int = 0
    inquiry_intents: int = 0
    confirmed_redemptions: int = 0
    confirmed_revenue_paise: int = 0


class RedemptionCreateRequest(BaseModel):
    business_id: UUID
    campaign_id: UUID
    link_id: UUID | None = None
    product_id: UUID | None = None
    quantity: int = Field(default=1, ge=1, le=10_000)
    sale_amount_paise: int = Field(ge=0, le=100_000_000_000)
    unit_cost_snapshot_paise: int | None = Field(default=None, ge=0, le=100_000_000_000)
    redemption_code: str = Field(default="", max_length=40)
    notes: str = Field(default="", max_length=300)
    data_source: Literal["tracked", "manual"] = "tracked"


class RedemptionResponse(BaseModel):
    id: UUID
    business_id: UUID
    campaign_id: UUID
    link_id: UUID | None = None
    product_id: UUID | None = None
    quantity: int
    sale_amount_paise: int
    unit_cost_snapshot_paise: int
    redemption_code: str
    notes: str
    data_source: RedemptionSource
    redeemed_at: datetime
    created_at: datetime


class PublicPromoOffer(BaseModel):
    offer_type: str
    original_price_paise: int
    discount_basis_points: int
    final_price_paise: int
    product_name: str


class PublicPromoPageResponse(BaseModel):
    slug: str
    channel: str
    headline: str
    description: str
    cta_label: str
    cta_type: CtaType
    destination_url: str
    promo_code: str
    expires_at: datetime | None = None
    business_name: str
    business_industry: str
    business_location: str
    campaign_name: str
    offer: PublicPromoOffer | None = None
    is_demo: bool = False


class PublicEventCreateRequest(BaseModel):
    event_type: PublicEventType
    visitor_session_id: str = Field(min_length=8, max_length=64)
    referrer_domain: str = Field(default="", max_length=120)

    @field_validator("visitor_session_id")
    @classmethod
    def validate_session_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not re.match(r"^[A-Za-z0-9_-]{8,64}$", cleaned):
            raise ValueError("visitor_session_id must be 8-64 alphanumeric/hyphen/underscore chars.")
        return cleaned


class PublicEventRecordResponse(BaseModel):
    recorded: bool
    deduplicated: bool
    event_type: PublicEventType
    note: str


class TrackingFunnelSummary(BaseModel):
    business_id: UUID
    campaign_id: UUID | None = None
    active_links_count: int
    page_visits: int
    cta_clicks: int
    inquiry_intents: int
    confirmed_redemptions: int
    confirmed_units_sold: int
    confirmed_revenue_paise: int
    confirmed_variable_cost_paise: int
    confirmed_contribution_paise: int
    visit_to_cta_pct: float | None = None
    cta_to_redemption_pct: float | None = None
    visit_to_redemption_pct: float | None = None
    data_scope: Literal["genuine_only", "include_demo"] = "genuine_only"
    excluded_demo_redemptions: int = 0
    attribution_disclosure: str
    links: list[CampaignLinkResponse]
    recent_redemptions: list[RedemptionResponse]


class CampaignEconomicsRequest(BaseModel):
    product_id: UUID | None = None
    selling_price_paise: int | None = Field(default=None, ge=0, le=100_000_000_000)
    variable_cost_paise: int | None = Field(default=None, ge=0, le=100_000_000_000)
    discount_basis_points: int = Field(default=0, ge=0, le=10_000)
    ad_spend_paise: int = Field(ge=0, le=100_000_000_000)
    expected_units_sold: int = Field(default=10, ge=0, le=1_000_000)


class CampaignEconomicsResponse(BaseModel):
    original_price_paise: int
    variable_cost_paise: int
    discount_basis_points: int
    offer_price_paise: int
    unit_contribution_paise: int
    unit_contribution_margin_pct: float | None = None
    ad_spend_paise: int
    expected_units_sold: int
    gross_revenue_paise: int
    total_variable_cost_paise: int
    total_contribution_paise: int
    net_contribution_profit_paise: int
    break_even_units: int | None = None
    break_even_revenue_paise: int | None = None
    contribution_roas: float | None = None
    profit_status: Literal["profitable", "breakeven", "net_loss", "unviable_unit_margin"]
    explanation: str
