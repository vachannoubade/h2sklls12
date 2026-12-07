from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Literal
from uuid import UUID

from app.analytics.contracts import safe_percentage, safe_ratio
from app.domain.money import format_inr_from_paise
from app.schemas.analytics import (
    AnalyticsKpiSummary,
    DailyChartPoint,
    PlatformChartPoint,
    RecommendationItem,
)

REACH_NOTE = (
    "Sum of daily recorded reach across entries; does not represent deduplicated unique people."
)
LIMITATIONS_NOTE = (
    "Based on manually entered or explicitly labelled sample campaign records; "
    "external market shifts and offline word-of-mouth are not captured."
)


def _paise_to_inr_float(paise: int) -> float:
    return float((Decimal(paise) / Decimal(100)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _safe_cpa_paise(spend_paise: int, conversions: int) -> int | None:
    if conversions <= 0:
        return None
    return int(
        (Decimal(spend_paise) / Decimal(conversions)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    )


def compute_analytics_bundle(
    records: list[dict[str, Any]],
    campaign_id: UUID | None = None,
    excluded_demo_count: int = 0,
) -> tuple[
    AnalyticsKpiSummary,
    list[DailyChartPoint],
    list[PlatformChartPoint],
    list[RecommendationItem],
]:
    total_reach = 0
    total_impressions_sum = 0
    impressions_record_count = 0
    clicks_with_impressions = 0
    total_engagements = 0
    total_clicks = 0
    total_conversions = 0
    total_spend = 0
    total_revenue = 0
    demo_count = 0
    duplicate_count = 0
    seen_keys: set[tuple[str, str, str]] = set()

    daily_acc: dict[str, dict[str, int]] = defaultdict(
        lambda: {
            "reach": 0,
            "engagements": 0,
            "clicks": 0,
            "conversions": 0,
            "spend_paise": 0,
            "attributed_revenue_paise": 0,
        }
    )
    plat_acc: dict[str, dict[str, int]] = defaultdict(
        lambda: {
            "reach": 0,
            "engagements": 0,
            "clicks": 0,
            "conversions": 0,
            "spend_paise": 0,
            "attributed_revenue_paise": 0,
        }
    )

    for row in records:
        reach = int(row.get("reach") or 0)
        impressions_val = row.get("impressions")
        engagements = int(row.get("engagements") or 0)
        clicks = int(row.get("clicks") or 0)
        conversions = int(row.get("conversions") or 0)
        spend = int(row.get("spend_paise") or 0)
        revenue = int(row.get("attributed_revenue_paise") or 0)
        dt_key = str(row["date"])[:10]
        plat_key = str(row["platform"]).strip() or "Other"

        if row.get("data_source") == "demo":
            demo_count += 1

        dedupe_key = (str(row.get("campaign_id") or ""), dt_key, plat_key)
        if dedupe_key in seen_keys:
            duplicate_count += 1
        else:
            seen_keys.add(dedupe_key)

        total_reach += reach
        if impressions_val is not None:
            impressions_record_count += 1
            total_impressions_sum += int(impressions_val)
            clicks_with_impressions += clicks

        total_engagements += engagements
        total_clicks += clicks
        total_conversions += conversions
        total_spend += spend
        total_revenue += revenue

        d_bucket = daily_acc[dt_key]
        d_bucket["reach"] += reach
        d_bucket["engagements"] += engagements
        d_bucket["clicks"] += clicks
        d_bucket["conversions"] += conversions
        d_bucket["spend_paise"] += spend
        d_bucket["attributed_revenue_paise"] += revenue

        p_bucket = plat_acc[plat_key]
        p_bucket["reach"] += reach
        p_bucket["engagements"] += engagements
        p_bucket["clicks"] += clicks
        p_bucket["conversions"] += conversions
        p_bucket["spend_paise"] += spend
        p_bucket["attributed_revenue_paise"] += revenue

    record_count = len(records)
    engagement_rate = safe_percentage(total_engagements, total_reach)
    ctr_coverage: Literal["complete", "partial", "unavailable"]
    if impressions_record_count == 0 or total_impressions_sum <= 0:
        ctr_pct = None
        ctr_coverage = "unavailable"
    else:
        ctr_pct = safe_percentage(clicks_with_impressions, total_impressions_sum)
        ctr_coverage = (
            "complete" if impressions_record_count == record_count else "partial"
        )
    conversion_rate = safe_percentage(total_conversions, total_clicks)
    cpa_paise = _safe_cpa_paise(total_spend, total_conversions)
    roas = safe_ratio(total_revenue, total_spend, places=2)
    included_sources = sorted(
        {str(row.get("data_source") or "manual") for row in records}
    )

    summary = AnalyticsKpiSummary(
        record_count=record_count,
        demo_record_count=demo_count,
        excluded_demo_count=excluded_demo_count,
        duplicate_record_count=duplicate_count,
        included_data_sources=included_sources,
        total_recorded_reach=total_reach,
        reach_aggregation="summed_daily_reach",
        unique_reach_available=False,
        reach_aggregation_note=REACH_NOTE,
        total_impressions=total_impressions_sum if impressions_record_count > 0 else None,
        impressions_record_count=impressions_record_count,
        impressions_coverage_pct=safe_percentage(impressions_record_count, record_count),
        ctr_coverage=ctr_coverage,
        total_engagements=total_engagements,
        total_clicks=total_clicks,
        total_conversions=total_conversions,
        total_spend_paise=total_spend,
        total_attributed_revenue_paise=total_revenue,
        engagement_rate_pct=engagement_rate,
        ctr_pct=ctr_pct,
        conversion_rate_pct=conversion_rate,
        conversion_rate_denominator="clicks",
        cost_per_conversion_paise=cpa_paise,
        roas=roas,
    )

    daily_series = [
        DailyChartPoint(
            date=dt,
            reach=vals["reach"],
            engagements=vals["engagements"],
            clicks=vals["clicks"],
            conversions=vals["conversions"],
            spend_paise=vals["spend_paise"],
            attributed_revenue_paise=vals["attributed_revenue_paise"],
            spend_inr=_paise_to_inr_float(vals["spend_paise"]),
            attributed_revenue_inr=_paise_to_inr_float(vals["attributed_revenue_paise"]),
        )
        for dt, vals in sorted(daily_acc.items(), key=lambda item: item[0])
    ]

    platform_series = [
        PlatformChartPoint(
            platform=plat,
            reach=vals["reach"],
            engagements=vals["engagements"],
            clicks=vals["clicks"],
            conversions=vals["conversions"],
            spend_paise=vals["spend_paise"],
            attributed_revenue_paise=vals["attributed_revenue_paise"],
            spend_inr=_paise_to_inr_float(vals["spend_paise"]),
            attributed_revenue_inr=_paise_to_inr_float(vals["attributed_revenue_paise"]),
            cost_per_conversion_paise=_safe_cpa_paise(vals["spend_paise"], vals["conversions"]),
            roas=safe_ratio(vals["attributed_revenue_paise"], vals["spend_paise"], places=2),
        )
        for plat, vals in sorted(
            plat_acc.items(), key=lambda item: item[1]["attributed_revenue_paise"], reverse=True
        )
    ]

    recommendations = build_deterministic_recommendations(
        summary=summary,
        platform_series=platform_series,
        campaign_id=campaign_id,
    )
    recommendations = _limit_small_sample_claims(recommendations, summary)

    return summary, daily_series, platform_series, recommendations


def _limit_small_sample_claims(
    recommendations: list[RecommendationItem],
    summary: AnalyticsKpiSummary,
) -> list[RecommendationItem]:
    """Downgrade confident wording when the dataset is too small to support it."""
    if summary.record_count >= 3:
        return recommendations

    adjusted: list[RecommendationItem] = []
    note = (
        f" Limited sample: only {summary.record_count} daily record(s); treat this as "
        "directional rather than a settled conclusion."
    )
    for rec in recommendations:
        priority = "medium" if rec.priority == "high" else rec.priority
        limitations = rec.limitations + note
        adjusted.append(
            rec.model_copy(update={"priority": priority, "limitations": limitations})
        )
    return adjusted


def build_deterministic_recommendations(
    summary: AnalyticsKpiSummary,
    platform_series: list[PlatformChartPoint],
    campaign_id: UUID | None = None,
) -> list[RecommendationItem]:
    recs: list[RecommendationItem] = []

    if summary.record_count == 0:
        recs.append(
            RecommendationItem(
                campaign_id=campaign_id,
                priority="info",
                supporting_metrics={"record_count": 0},
                observation="No campaign performance records have been logged yet.",
                suggested_action=(
                    "Record daily reach, clicks, conversions, ad spend, and attributed revenue "
                    "for at least 3 days after running your posts or WhatsApp broadcasts."
                ),
                rationale="Improvement intelligence requires actual measured campaign outcomes rather than estimates.",
                success_metric="Log at least 3 daily campaign records across active channels.",
                limitations=LIMITATIONS_NOTE,
                generation_source="rule_based",
            )
        )
        return recs

    if summary.record_count < 3 or summary.total_recorded_reach < 100:
        recs.append(
            RecommendationItem(
                campaign_id=campaign_id,
                priority="info",
                supporting_metrics={
                    "record_count": summary.record_count,
                    "total_recorded_reach": summary.total_recorded_reach,
                },
                observation=(
                    f"Only {summary.record_count} performance record(s) with "
                    f"{summary.total_recorded_reach} cumulative reach logged so far."
                ),
                suggested_action=(
                    "Collect 3 to 5 daily records before making large budget shifts across channels."
                ),
                rationale="Small sample sizes can fluctuate sharply from a single order or post.",
                success_metric="Reach at least 3 daily records and 100 cumulative reach before shifting spend.",
                limitations=LIMITATIONS_NOTE,
                generation_source="rule_based",
            )
        )

    # Rule: Positive spend with zero conversions
    if summary.total_spend_paise > 0 and summary.total_conversions == 0:
        recs.append(
            RecommendationItem(
                campaign_id=campaign_id,
                priority="high",
                supporting_metrics={
                    "spend_paise": summary.total_spend_paise,
                    "clicks": summary.total_clicks,
                    "conversions": 0,
                },
                observation=(
                    f"Recorded {format_inr_from_paise(summary.total_spend_paise)} in ad spend and "
                    f"{summary.total_clicks} clicks, but 0 conversions so far."
                ),
                suggested_action=(
                    "Experiment with tightening local geography targeting, stating the INR price upfront "
                    "in captions, and using a direct reply-to-order WhatsApp call to action."
                ),
                rationale="Spending without conversions indicates either audience mismatch or friction at the inquiry step.",
                success_metric="Achieve at least 1 confirmed conversion within the next ₹500 of ad spend.",
                limitations=LIMITATIONS_NOTE,
                generation_source="rule_based",
            )
        )

    # Rule: Strong clicks but weak click-to-conversion rate (< 3.5%)
    if (
        summary.total_clicks >= 25
        and summary.total_conversions > 0
        and summary.conversion_rate_pct is not None
        and summary.conversion_rate_pct < 3.5
    ):
        recs.append(
            RecommendationItem(
                campaign_id=campaign_id,
                priority="high",
                supporting_metrics={
                    "clicks": summary.total_clicks,
                    "conversions": summary.total_conversions,
                    "conversion_rate_pct": summary.conversion_rate_pct,
                },
                observation=(
                    f"Posts generated {summary.total_clicks} clicks, but only "
                    f"{summary.conversion_rate_pct:.2f}% converted into recorded orders ({summary.total_conversions} conversions)."
                ),
                suggested_action=(
                    "Test a margin-protected introductory offer in Smart Offers and shorten response time "
                    "on customer inquiries."
                ),
                rationale="High click interest paired with low conversion points to pricing hesitation or checkout/reply friction.",
                success_metric="Lift click-to-conversion rate above 3.5% over the next 3 logged days.",
                limitations=LIMITATIONS_NOTE,
                generation_source="rule_based",
            )
        )

    # Rule: Multi-platform CPA efficiency comparison
    qualified_platforms = [
        p
        for p in platform_series
        if p.conversions >= 2 and p.cost_per_conversion_paise is not None and p.spend_paise > 0
    ]
    if len(qualified_platforms) >= 2:
        ranked = sorted(
            qualified_platforms,
            key=lambda p: p.cost_per_conversion_paise or 0,
        )
        best = ranked[0]
        worst = ranked[-1]
        best_cpa = best.cost_per_conversion_paise
        worst_cpa = worst.cost_per_conversion_paise
        if (
            best_cpa is not None
            and worst_cpa is not None
            and worst_cpa >= int(best_cpa * 1.2)
        ):
            recs.append(
                RecommendationItem(
                    campaign_id=campaign_id,
                    priority="high",
                    supporting_metrics={
                        "lower_cpa_platform": best.platform,
                        "lower_cpa_paise": best_cpa,
                        "higher_cpa_platform": worst.platform,
                        "higher_cpa_paise": worst_cpa,
                    },
                    observation=(
                        f"{best.platform} achieved a cost per conversion of "
                        f"{format_inr_from_paise(best_cpa)} ({best.conversions} conversions) "
                        f"compared with {format_inr_from_paise(worst_cpa)} on {worst.platform}."
                    ),
                    suggested_action=(
                        f"Test shifting 20–30% of next week's promotional budget from {worst.platform} "
                        f"toward {best.platform} while tracking whether cost per conversion holds steady."
                    ),
                    rationale="Reallocating incremental budget toward the lower-CPA channel tests efficiency gains without cutting discovery completely.",
                    success_metric=f"Keep {best.platform} cost per conversion within 15% of {format_inr_from_paise(best_cpa)} after reallocation.",
                    limitations=LIMITATIONS_NOTE,
                    generation_source="rule_based",
                )
            )

    # Rule: Healthy ROAS >= 2.0x
    if summary.roas is not None and summary.roas >= 2.0 and summary.total_conversions >= 3:
        recs.append(
            RecommendationItem(
                campaign_id=campaign_id,
                priority="medium",
                supporting_metrics={
                    "roas": summary.roas,
                    "attributed_revenue_paise": summary.total_attributed_revenue_paise,
                    "spend_paise": summary.total_spend_paise,
                },
                observation=(
                    f"Campaign recorded {format_inr_from_paise(summary.total_attributed_revenue_paise)} "
                    f"attributed revenue on {format_inr_from_paise(summary.total_spend_paise)} spend "
                    f"({summary.roas:.2f}x ROAS)."
                ),
                suggested_action=(
                    "Reuse the top-performing product message for a follow-up campaign and test a modest "
                    "15–20% budget increase while verifying gross profit after variable product costs."
                ),
                rationale="Positive ROAS above 2.0x suggests promising top-line return, though unit variable costs must still be deducted.",
                success_metric="Maintain ROAS >= 2.0x and positive net contribution profit after scaling spend.",
                limitations=LIMITATIONS_NOTE,
                generation_source="rule_based",
            )
        )

    if not recs:
        recs.append(
            RecommendationItem(
                campaign_id=campaign_id,
                priority="medium",
                supporting_metrics={
                    "reach": summary.total_recorded_reach,
                    "engagements": summary.total_engagements,
                    "conversions": summary.total_conversions,
                },
                observation=(
                    f"Recorded {summary.total_recorded_reach} reach, {summary.total_engagements} engagements, "
                    f"and {summary.total_conversions} conversions."
                ),
                suggested_action=(
                    "Compare two distinct content hooks (product close-up vs customer value offer) in Content Studio "
                    "over the next 3 days to lift click-through and inquiry rates."
                ),
                rationale="Structured A/B message testing identifies which local angle converts best.",
                success_metric="Compare click-to-conversion rate across both hooks over 3 consecutive days.",
                limitations=LIMITATIONS_NOTE,
                generation_source="rule_based",
            )
        )

    return recs
