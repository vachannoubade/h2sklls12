# MarketMate AI — Data Model & RLS Contract

Authoritative SQL migrations:
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0002_rls_and_grants.sql`

## Core Conventions
- Primary keys: `uuid DEFAULT gen_random_uuid()`.
- Financial columns: `bigint` integer paise (`1 INR = 100 paise`), non-negative constraints.
- Discount percentages: `integer` basis points (`0..10000`, where `100 bps = 1.00%`).
- Cross-business integrity: Composite foreign keys `(campaign_id, business_id)` and `(product_id, business_id)` on `campaign_products`, `offers`, and `generated_contents`.
- Uniqueness: `performance_records` enforces `UNIQUE (campaign_id, date, platform)`.

## Row Level Security (RLS)
- RLS is enabled on all 10 tables: `businesses`, `products`, `customer_segments`, `campaigns`, `campaign_products`, `campaign_activities`, `generated_contents`, `offers`, `performance_records`, `recommendations`.
- `anon` has no table grants; `authenticated` has explicit `SELECT, INSERT, UPDATE, DELETE` grants scoped by `owner_id = auth.uid()`, `is_business_owner(business_id)`, or `is_campaign_owner(campaign_id)`.
- Every `UPDATE` policy enforces both `USING` and `WITH CHECK` to prevent cross-business reassignment.
