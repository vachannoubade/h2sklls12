from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

SupportedLanguage = Literal["en", "hi", "mr"]
CampaignStatus = Literal["draft", "planned", "active", "completed", "archived"]
SegmentSource = Literal["ai_inferred", "user_provided", "fallback_template"]
GenerationSource = Literal["user_created", "ai_generated", "fallback_template"]
ContentGenerationSource = Literal["ai_generated", "fallback_template", "user_edited"]
PerformanceDataSource = Literal["manual", "csv_import", "demo"]


class AuthenticatedUserDTO(BaseModel):
    user_id: str
    email: str | None = None
    role: str = "authenticated"


class BusinessRecord(BaseModel):
    id: UUID
    owner_id: UUID
    name: str
    industry: str
    description: str = ""
    location: str = ""
    target_geography: str = ""
    business_goal: str = ""
    marketing_budget_paise: int = Field(ge=0)
    preferred_language: SupportedLanguage = "en"
    created_at: datetime
    updated_at: datetime


class ProductRecord(BaseModel):
    id: UUID
    business_id: UUID
    name: str
    description: str = ""
    category: str = ""
    selling_price_paise: int = Field(ge=0)
    variable_cost_paise: int = Field(ge=0)
    is_active: bool = True
    created_at: datetime
    updated_at: datetime


class CampaignRecord(BaseModel):
    id: UUID
    business_id: UUID
    name: str
    objective: str = ""
    start_date: date | None = None
    end_date: date | None = None
    budget_paise: int = Field(ge=0)
    target_audience: str = ""
    selected_channels: list[str] = Field(default_factory=list)
    strategy: str = ""
    status: CampaignStatus = "draft"
    generation_source: GenerationSource = "user_created"
    created_at: datetime
    updated_at: datetime
