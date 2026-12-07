from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

from app.schemas.domain import SupportedLanguage

MAX_MONEY_PAISE = 100_000_000_000  # ₹100 crore cap in paise


class BusinessCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    industry: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=1000)
    location: str = Field(default="", max_length=160)
    target_geography: str = Field(default="", max_length=160)
    business_goal: str = Field(default="", max_length=300)
    marketing_budget_paise: StrictInt = Field(default=0, ge=0, le=MAX_MONEY_PAISE)
    preferred_language: SupportedLanguage = "en"

    @field_validator("name", "industry", mode="before")
    @classmethod
    def strip_required_text(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("This field cannot be blank.")
            return cleaned
        return value

    @field_validator("description", "location", "target_geography", "business_goal", mode="before")
    @classmethod
    def strip_optional_text(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class BusinessUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    industry: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=1000)
    location: str | None = Field(default=None, max_length=160)
    target_geography: str | None = Field(default=None, max_length=160)
    business_goal: str | None = Field(default=None, max_length=300)
    marketing_budget_paise: StrictInt | None = Field(default=None, ge=0, le=MAX_MONEY_PAISE)
    preferred_language: SupportedLanguage | None = None

    @field_validator("name", "industry", mode="before")
    @classmethod
    def strip_required_if_present(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("This field cannot be blank.")
            return cleaned
        return value

    @field_validator("description", "location", "target_geography", "business_goal", mode="before")
    @classmethod
    def strip_optional_if_present(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class BusinessResponse(BaseModel):
    id: UUID
    owner_id: UUID
    name: str
    industry: str
    description: str
    location: str
    target_geography: str
    business_goal: str
    marketing_budget_paise: int
    preferred_language: SupportedLanguage
    created_at: datetime
    updated_at: datetime
