# MarketMate AI — Data Model & RLS Contract

Authoritative SQL migrations (apply in order):
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0002_rls_and_grants.sql`
- `supabase/migrations/0003_atomic_campaign_bundle.sql`

## Core Conventions
- Primary keys: `uuid DEFAULT gen_random_uuid()`.
- Financial columns: `bigint` integer paise (`1 INR = 100 paise`), non-negative constraints.
- Discount percentages: `integer` basis points (`0..10000`, where `100 bps = 1.00%`).
- Cross-business integrity: composite foreign keys `(campaign_id, business_id)` and `(product_id, business_id)` on `campaign_products`, `offers`, and `generated_contents`.
- Uniqueness: `performance_records` enforces `UNIQUE (campaign_id, date, platform)`. `campaigns` enforces `UNIQUE (id, business_id)` so composite FKs remain valid.

## Row Level Security (RLS)
- RLS is enabled on all 10 tables: `businesses`, `products`, `customer_segments`, `campaigns`, `campaign_products`, `campaign_activities`, `generated_contents`, `offers`, `performance_records`, `recommendations`.
- `anon` has no table grants; `authenticated` has explicit `SELECT, INSERT, UPDATE, DELETE` grants scoped by `owner_id = auth.uid()`, `is_business_owner(business_id)`, or `is_campaign_owner(campaign_id)`.
- Every `UPDATE` policy enforces both `USING` and `WITH CHECK` to prevent cross-business reassignment.
- Never disable RLS to resolve an application error. The backend forwards the user's bearer token on every user-scoped Data API call.

## Functions added by `0003_atomic_campaign_bundle.sql`

### `public.save_campaign_bundle(p_bundle jsonb) returns jsonb`
- `SECURITY INVOKER`: runs as the caller, so `auth.uid()` and all RLS policies remain authoritative.
- Inserts the campaign, selected-product links, activities, customer segments, and generated content in one PostgREST transaction.
- Validates that the caller owns the business and that every selected product belongs to it.
- Returns `{campaign, product_ids, activities}` for the saved bundle.
- Execute is granted only to `authenticated`; `anon` and `PUBLIC` are revoked.
- `SET search_path = pg_catalog, pg_temp`; all application objects are schema-qualified.

### `public.marketmate_schema_status() returns jsonb`
- `SECURITY DEFINER`, read-only, and data-free: returns only schema version plus, for each expected table, `present`, `rls_enabled`, and `policy_count`.
- Used by `GET /api/health` to distinguish missing tables, disabled RLS, an absent function (`PGRST202`), and a rejected probe (HTTP 401/403 → `unverified`, never `ready`).
- Execute is granted to `anon` and `authenticated` because the result contains no business data.
- `SET search_path = pg_catalog, pg_temp` to prevent search-path hijacking.

## Data-source labels
- Performance rows use `data_source IN ('manual', 'csv_import', 'demo')`.
- The public `POST /api/performance` contract accepts only `manual` or `csv_import`; `demo` rows are created exclusively by the confirmation-gated sample seeder.
- Analytics excludes `demo` rows by default (`include_demo=false`) and reports them separately.
