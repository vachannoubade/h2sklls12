# MarketMate AI — Deterministic Python Analytics Formulas

All calculations use integer paise or Python `Decimal` (`backend/app/domain/money.py`, `backend/app/analytics/contracts.py`).
Division by zero is prohibited: undefined denominators return `null` (never `0`).

| Metric | Formula | Undefined When |
|---|---|---|
| Engagement Rate (%) | `(engagements / reach) * 100` | `reach <= 0` |
| Click-Through Rate / CTR (%) | `(clicks from records with impressions / summed impressions) * 100` | no record has impressions, or summed impressions `<= 0` |
| Conversion Rate / CVR (%) | `(conversions / clicks) * 100` | `clicks <= 0` |
| Cost Per Conversion (paise) | `spend_paise / conversions` | `conversions <= 0` |
| Return on Ad Spend (ROAS) | `attributed_revenue_paise / spend_paise` | `spend_paise <= 0` |
| Gross Profit / Unit (paise) | `final_price_paise - variable_cost_paise` | — |
| Gross Margin (%) | `(gross_profit_paise / final_price_paise) * 100` | `final_price_paise <= 0` |
| Max Safe Discount (bps) | `floor(((price - cost - min_profit) / price) * 10000)` | `price <= 0` |
| Budget Utilization (%) | `(total_spend_paise / campaign_budget_paise) * 100` | `campaign_budget_paise <= 0` |

## Disclosure rules
- CTR is not approximated from reach. If impressions are missing, CTR is `null` and `ctr_coverage = "unavailable"`.
- `ctr_coverage` is `partial` when only some records have impressions, and `complete` when every record in scope does.
- `total_impressions` is the sum over records that logged impressions; `impressions_record_count` and `impressions_coverage_pct` disclose coverage.
- Reach is summed daily reach, not unique people. The API sets `reach_aggregation = "summed_daily_reach"` and `unique_reach_available = false`.
- Duplicate `(campaign_id, date, platform)` rows are counted in `duplicate_record_count` and disclosed rather than silently discarded.
- `data_scope = "genuine_only"` excludes `data_source = "demo"` rows by default; `excluded_demo_count` reports how many were excluded.
- `included_data_sources` lists the data sources actually aggregated.
- Recommendations with fewer than three records are downgraded and labelled as limited-sample/directional.
