from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, field_validator

from app.analytics.contracts import safe_percentage
from app.schemas.business import MAX_MONEY_PAISE


class ProductCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_id: UUID
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    category: str = Field(default="", max_length=80)
    selling_price_paise: StrictInt = Field(ge=0, le=MAX_MONEY_PAISE)
    variable_cost_paise: StrictInt = Field(ge=0, le=MAX_MONEY_PAISE)
    is_active: StrictBool = True

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("Product name cannot be blank.")
            return cleaned
        return value

    @field_validator("description", "category", mode="before")
    @classmethod
    def strip_optional(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class ProductUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    category: str | None = Field(default=None, max_length=80)
    selling_price_paise: StrictInt | None = Field(default=None, ge=0, le=MAX_MONEY_PAISE)
    variable_cost_paise: StrictInt | None = Field(default=None, ge=0, le=MAX_MONEY_PAISE)
    is_active: StrictBool | None = None

    @field_validator("name", mode="before")
    @classmethod
    def strip_name_if_present(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("Product name cannot be blank.")
            return cleaned
        return value

    @field_validator("description", "category", mode="before")
    @classmethod
    def strip_optional_if_present(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class ProductResponse(BaseModel):
    id: UUID
    business_id: UUID
    name: str
    description: str
    category: str
    selling_price_paise: int
    variable_cost_paise: int
    is_active: bool
    unit_gross_profit_paise: int
    unit_gross_margin_pct: float | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_record(cls, row: dict[str, object]) -> "ProductResponse":
        selling = int(str(row["selling_price_paise"]))
        cost = int(str(row["variable_cost_paise"]))
        gross_profit = selling - cost
        margin_pct = safe_percentage(gross_profit, selling)
        return cls.model_validate(
            {
                **row,
                "unit_gross_profit_paise": gross_profit,
                "unit_gross_margin_pct": margin_pct,
            }
        )
