# MarketMate AI — Deterministic Python Analytics Formulas

All calculations use integer paise or Python `Decimal` (`backend/app/domain/money.py`, `backend/app/analytics/contracts.py`).
Division by zero is prohibited: undefined denominators return `null` (never `0`).

| Metric | Formula | Undefined When |
|---|---|---|
| Engagement Rate (%) | `(engagements / reach) * 100` | `reach <= 0` |
| Click-Through Rate / CTR (%) | `(clicks / impressions) * 100` (or `clicks / reach` if impressions null, labelled explicitly) | denominator `<= 0` |
| Conversion Rate / CVR (%) | `(conversions / clicks) * 100` | `clicks <= 0` |
| Cost Per Conversion (paise) | `spend_paise / conversions` | `conversions <= 0` |
| Return on Ad Spend (ROAS) | `attributed_revenue_paise / spend_paise` | `spend_paise <= 0` |
| Gross Profit / Unit (paise) | `final_price_paise - variable_cost_paise` | — |
| Gross Margin (%) | `(gross_profit_paise / final_price_paise) * 100` | `final_price_paise <= 0` |
| Max Safe Discount (bps) | `floor(((price - cost - min_profit) / price) * 10000)` | `price <= 0` |
| Budget Utilization (%) | `(total_spend_paise / campaign_budget_paise) * 100` | `campaign_budget_paise <= 0` |
