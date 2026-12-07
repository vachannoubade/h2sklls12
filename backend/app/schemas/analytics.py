from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator, model_validator

from app.schemas.business import MAX_MONEY_PAISE
from app.schemas.domain import PerformanceDataSource


class PerformanceCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    campaign_id: UUID
    record_date: date
    platform: str = Field(min_length=1, max_length=50)
    reach: StrictInt = Field(default=0, ge=0, le=100_000_000)
    impressions: StrictInt | None = Field(default=None, ge=0, le=100_000_000)
    engagements: StrictInt = Field(default=0, ge=0, le=100_000_000)
    clicks: StrictInt = Field(default=0, ge=0, le=100_000_000)
    conversions: StrictInt = Field(default=0, ge=0, le=100_000_000)
    spend_paise: StrictInt = Field(default=0, ge=0, le=MAX_MONEY_PAISE)
    attributed_revenue_paise: StrictInt = Field(default=0, ge=0, le=MAX_MONEY_PAISE)
    # "demo" is reserved for the dedicated, explicitly labelled sample seeder.
    data_source: Literal["manual", "csv_import"] = "manual"

    @field_validator("platform", mode="before")
    @classmethod
    def strip_platform(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("Platform cannot be blank.")
            return cleaned
        return value


class PerformanceUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reach: StrictInt | None = Field(default=None, ge=0, le=100_000_000)
    impressions: StrictInt | None = Field(default=None, ge=0, le=100_000_000)
    engagements: StrictInt | None = Field(default=None, ge=0, le=100_000_000)
    clicks: StrictInt | None = Field(default=None, ge=0, le=100_000_000)
    conversions: StrictInt | None = Field(default=None, ge=0, le=100_000_000)
    spend_paise: StrictInt | None = Field(default=None, ge=0, le=MAX_MONEY_PAISE)
    attributed_revenue_paise: StrictInt | None = Field(default=None, ge=0, le=MAX_MONEY_PAISE)

    @model_validator(mode="after")
    def reject_explicit_nulls_for_required_metrics(self) -> "PerformanceUpdateRequest":
        # impressions is nullable by design; every other metric column is NOT NULL.
        for field_name in self.model_fields_set:
            if field_name == "impressions":
                continue
            if getattr(self, field_name) is None:
                raise ValueError(
                    f"{field_name} cannot be null. Omit it to leave the value unchanged."
                )
        return self


class PerformanceRecordResponse(BaseModel):
    id: UUID
    campaign_id: UUID
    date: date
    platform: str
    reach: int
    impressions: int | None
    engagements: int
    clicks: int
    conversions: int
    spend_paise: int
    attributed_revenue_paise: int
    data_source: PerformanceDataSource
    created_at: datetime
    updated_at: datetime


class AnalyticsKpiSummary(BaseModel):
    record_count: int
    demo_record_count: int
    excluded_demo_count: int
    duplicate_record_count: int
    included_data_sources: list[str]
    total_recorded_reach: int
    reach_aggregation: Literal["summed_daily_reach"]
    unique_reach_available: bool
    reach_aggregation_note: str
    total_impressions: int | None
    impressions_record_count: int
    impressions_coverage_pct: float | None
    ctr_coverage: Literal["complete", "partial", "unavailable"]
    total_engagements: int
    total_clicks: int
    total_conversions: int
    total_spend_paise: int
    total_attributed_revenue_paise: int
    engagement_rate_pct: float | None
    ctr_pct: float | None
    conversion_rate_pct: float | None
    conversion_rate_denominator: str
    cost_per_conversion_paise: int | None
    roas: float | None


class DailyChartPoint(BaseModel):
    date: str
    reach: int
    engagements: int
    clicks: int
    conversions: int
    spend_paise: int
    attributed_revenue_paise: int
    spend_inr: float
    attributed_revenue_inr: float


class PlatformChartPoint(BaseModel):
    platform: str
    reach: int
    engagements: int
    clicks: int
    conversions: int
    spend_paise: int
    attributed_revenue_paise: int
    spend_inr: float
    attributed_revenue_inr: float
    cost_per_conversion_paise: int | None
    roas: float | None


class RecommendationItem(BaseModel):
    id: UUID | None = None
    campaign_id: UUID | None = None
    priority: Literal["high", "medium", "info"] = "medium"
    supporting_metrics: dict[str, Any]
    observation: str
    suggested_action: str
    rationale: str
    success_metric: str = ""
    limitations: str
    generation_source: Literal["ai_generated", "rule_based", "fallback_template"]
    created_at: datetime | None = None


class AnalyticsDashboardResponse(BaseModel):
    business_id: UUID
    campaign_id: UUID | None
    data_scope: Literal["genuine_only", "include_demo"]
    active_products_count: int
    saved_campaigns_count: int
    active_campaigns_count: int
    summary: AnalyticsKpiSummary
    daily_series: list[DailyChartPoint]
    platform_series: list[PlatformChartPoint]
    recommendations: list[RecommendationItem]
    records: list[PerformanceRecordResponse]


class DemoSeedRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirm_sample_data: Literal[True]


class DemoSeedResponse(BaseModel):
    business_id: UUID
    business_name: str
    campaign_id: UUID
    product_ids: list[UUID]
    records_created: int
    notice: str
