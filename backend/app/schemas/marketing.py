from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

from app.schemas.business import MAX_MONEY_PAISE
from app.schemas.domain import CampaignStatus, SupportedLanguage

ContentType = Literal["instagram_caption", "whatsapp_message", "reel_hook"]
ActivityStatus = Literal["pending", "in_progress", "completed", "skipped"]


class GeneratedSegmentDraft(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    customer_needs: str = Field(default="", max_length=500)
    recommended_channels: list[str] = Field(default_factory=list)
    rationale: str = Field(default="", max_length=500)


class GeneratedActivityDraft(BaseModel):
    day_offset: int = Field(default=0, ge=0, le=13)
    scheduled_date: date
    platform: str = Field(min_length=1, max_length=50)
    activity_type: str = Field(min_length=1, max_length=60)
    description: str = Field(default="", max_length=500)


class GeneratedContentDraft(BaseModel):
    platform: str = Field(min_length=1, max_length=50)
    content_type: ContentType
    language: SupportedLanguage = "en"
    content_body: str = Field(min_length=1, max_length=2500)
    call_to_action: str = Field(default="", max_length=240)
    hashtags: list[str] = Field(default_factory=list)


class CampaignGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_id: UUID
    campaign_name: str = Field(min_length=1, max_length=140)
    product_ids: list[UUID] = Field(min_length=1, max_length=10)
    objective: str = Field(min_length=1, max_length=300)
    budget_paise: StrictInt = Field(ge=0, le=MAX_MONEY_PAISE)
    duration_days: StrictInt = Field(default=7, ge=1, le=7)
    start_date: date | None = None
    preferred_platforms: list[str] = Field(
        default_factory=lambda: ["Instagram", "WhatsApp"],
        min_length=1,
        max_length=5,
    )
    language: SupportedLanguage = "en"

    @field_validator("campaign_name", "objective", mode="before")
    @classmethod
    def strip_text(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("This field cannot be blank.")
            return cleaned
        return value


class CampaignPlanPreview(BaseModel):
    campaign_name: str
    objective: str
    budget_paise: int
    duration_days: int
    start_date: date
    end_date: date
    selected_channels: list[str]
    target_audience_summary: str
    strategy: str
    marketing_rationale: str
    segments: list[GeneratedSegmentDraft]
    activities: list[GeneratedActivityDraft]
    contents: list[GeneratedContentDraft]
    generation_source: Literal["ai_generated", "fallback_template"]
    source_detail: str


class CampaignSaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_id: UUID
    product_ids: list[UUID] = Field(min_length=1, max_length=10)
    name: str = Field(min_length=1, max_length=140)
    objective: str = Field(default="", max_length=300)
    start_date: date
    end_date: date
    budget_paise: StrictInt = Field(ge=0, le=MAX_MONEY_PAISE)
    target_audience: str = Field(default="", max_length=500)
    selected_channels: list[str] = Field(default_factory=list)
    strategy: str = Field(default="", max_length=2500)
    status: CampaignStatus = "planned"
    generation_source: Literal["user_created", "ai_generated", "fallback_template"] = (
        "fallback_template"
    )
    segments: list[GeneratedSegmentDraft] = Field(default_factory=list)
    activities: list[GeneratedActivityDraft] = Field(default_factory=list)
    contents: list[GeneratedContentDraft] = Field(default_factory=list)


class CampaignUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=140)
    objective: str | None = Field(default=None, max_length=300)
    budget_paise: StrictInt | None = Field(default=None, ge=0, le=MAX_MONEY_PAISE)
    target_audience: str | None = Field(default=None, max_length=500)
    strategy: str | None = Field(default=None, max_length=2500)
    status: CampaignStatus | None = None
    start_date: date | None = None
    end_date: date | None = None


class CampaignActivityRecord(BaseModel):
    id: UUID
    campaign_id: UUID
    scheduled_date: date
    platform: str
    activity_type: str
    description: str
    completion_status: ActivityStatus
    created_at: datetime


class CampaignResponse(BaseModel):
    id: UUID
    business_id: UUID
    name: str
    objective: str
    start_date: date | None
    end_date: date | None
    budget_paise: int
    target_audience: str
    selected_channels: list[str]
    strategy: str
    status: CampaignStatus
    generation_source: Literal["user_created", "ai_generated", "fallback_template"]
    product_ids: list[UUID] = Field(default_factory=list)
    activities: list[CampaignActivityRecord] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class CustomerSegmentResponse(BaseModel):
    id: UUID
    business_id: UUID
    name: str
    description: str
    customer_needs: str
    recommended_channels: list[str]
    rationale: str
    source: Literal["ai_inferred", "user_provided", "fallback_template"]
    created_at: datetime


class ContentGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_id: UUID
    campaign_id: UUID | None = None
    product_ids: list[UUID] = Field(default_factory=list, max_length=10)
    platform: Literal["Instagram", "WhatsApp", "Facebook"] = "Instagram"
    content_type: ContentType = "instagram_caption"
    language: SupportedLanguage = "en"
    custom_focus: str = Field(default="", max_length=240)


class ContentPreviewResponse(BaseModel):
    draft: GeneratedContentDraft
    generation_source: Literal["ai_generated", "fallback_template"]
    source_detail: str


class ContentSaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_id: UUID
    campaign_id: UUID | None = None
    platform: str = Field(min_length=1, max_length=50)
    content_type: ContentType
    language: SupportedLanguage = "en"
    content_body: str = Field(min_length=1, max_length=2500)
    call_to_action: str = Field(default="", max_length=240)
    hashtags: list[str] = Field(default_factory=list, max_length=20)
    generation_source: Literal["ai_generated", "fallback_template", "user_edited"] = (
        "fallback_template"
    )


class GeneratedContentResponse(BaseModel):
    id: UUID
    business_id: UUID
    campaign_id: UUID | None
    platform: str
    content_type: str
    language: SupportedLanguage
    content_body: str
    call_to_action: str
    hashtags: list[str]
    generation_source: Literal["ai_generated", "fallback_template", "user_edited"]
    created_at: datetime
