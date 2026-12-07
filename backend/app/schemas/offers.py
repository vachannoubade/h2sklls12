from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from app.domain.offers import OfferSafetyStatus


class OfferSimulateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: UUID
    discount_basis_points: StrictInt = Field(ge=0, le=10000)
    target_min_margin_basis_points: StrictInt = Field(default=2000, ge=0, le=10000)


class OfferSuggestionSchema(BaseModel):
    offer_type: str
    title: str
    discount_basis_points: int
    final_price_paise: int
    gross_profit_paise: int
    gross_margin_pct: float | None
    headline: str
    rationale: str


class OfferSimulationResponse(BaseModel):
    product_id: UUID
    product_name: str
    original_price_paise: int
    variable_cost_paise: int
    current_gross_profit_paise: int
    current_gross_margin_pct: float | None
    discount_basis_points: int
    discount_pct: float
    target_min_margin_basis_points: int
    target_min_margin_pct: float
    final_price_paise: int
    gross_profit_after_discount_paise: int
    gross_margin_after_discount_pct: float | None
    max_breakeven_discount_basis_points: int
    max_breakeven_discount_pct: float
    min_safe_offer_price_paise: int | None
    max_safe_discount_basis_points: int | None
    max_safe_discount_pct: float | None
    safety_status: OfferSafetyStatus
    is_safe_to_save: bool
    warning_message: str | None
    scope_disclaimer: str
    suggestions: list[OfferSuggestionSchema]


class OfferSaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_id: UUID
    campaign_id: UUID
    product_id: UUID
    offer_type: Literal[
        "percentage_discount",
        "fixed_price_offer",
        "limited_time_offer",
        "value_highlight",
    ] = "percentage_discount"
    discount_basis_points: StrictInt = Field(ge=0, le=10000)
    target_min_margin_basis_points: StrictInt = Field(default=0, ge=0, le=10000)


class OfferResponse(BaseModel):
    id: UUID
    business_id: UUID
    campaign_id: UUID
    product_id: UUID
    offer_type: str
    original_price_paise: int
    cost_snapshot_paise: int
    discount_basis_points: int
    final_price_paise: int
    gross_profit_paise: int
    gross_margin_pct: float | None = None
    created_at: datetime
