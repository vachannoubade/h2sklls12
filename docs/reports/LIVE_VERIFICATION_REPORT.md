# MarketMate AI — Live Integration Verification Report

**Date**: 2026-12-07
**Branch**: `competition-hardening`

This report records exact executed live verification results against external cloud services (`kqfcinsdtruxbtnyepwf.supabase.co` and `generativelanguage.googleapis.com`) and distinguishes verified live checks from remaining operator-gated steps.

---

## 1. Live Supabase Schema, RLS & Public RPC Verification — VERIFIED LIVE

Probed `https://kqfcinsdtruxbtnyepwf.supabase.co` after the operator executed `supabase/apply_all_migrations.sql`:

| Check | Live Result | Meaning |
|---|---|---|
| `GET /auth/v1/health` | **HTTP 200** | Supabase Auth service healthy |
| `GET /auth/v1/.well-known/jwks.json` | **HTTP 200** (1 ES256 key) | Asymmetric JWT verification available |
| `POST /rest/v1/rpc/marketmate_schema_status` | **HTTP 200**, `schema_version: "0004"` | Migrations `0001`–`0004` applied |
| **Table & RLS Audit (13/13 tables)** | Every table `present: true`, `rls_enabled: true` | `businesses` (4), `products` (4), `customer_segments` (4), `campaigns` (4), `campaign_products` (4), `campaign_activities` (4), `generated_contents` (4), `offers` (4), `performance_records` (4), `recommendations` (4), `campaign_links` (4), `campaign_events` (2), `campaign_redemptions` (4) |
| **Anonymous Direct Table Access** (`businesses`, `campaign_links`, `campaign_events`, `campaign_redemptions`) | **HTTP 401 (`42501 permission denied`)** on all 4 tested tables | `anon` has zero direct table access |
| `POST /rest/v1/rpc/get_public_promo_page` (unknown slug) | **HTTP 200**, `null` | Safe public lookup RPC active |
| `POST /rest/v1/rpc/record_public_campaign_event` (`p_event_type='sale'`) | **HTTP 400 (`22023 Unsupported public event type.`)** | Server-side DB check blocks fake sale injection via public tracking RPC |

### Security Review of `0004` `SECURITY DEFINER` RPCs
- `public.get_public_promo_page(p_slug text)`, `public.record_public_campaign_event(...)`, and `public.marketmate_schema_status()` all set `SET search_path = pg_catalog, pg_temp`, schema-qualify all objects (`public.*`), revoke privileges from `PUBLIC`, and grant `EXECUTE` only to `anon, authenticated`.
- `get_public_promo_page` returns only public promotional attributes (business display name, industry, location, headline, CTA, promo code, discounted price) and never returns `variable_cost_paise`, `cost_snapshot_paise`, `gross_profit_paise`, `owner_id`, or `budget_paise`.
- `record_public_campaign_event` validates event types (`page_visit`, `cta_click`, `inquiry_intent`), enforces `dedupe_hash` length (16–128 chars), verifies the link is active and unexpired, and performs `ON CONFLICT (link_id, event_type, dedupe_hash) DO NOTHING`.

---

## 2. Live Google Gemini Verification — VERIFIED LIVE (ZERO MOCKS)

- **Model**: `gemini-3.5-flash-lite` with `thinkingConfig: {"thinkingLevel": "minimal"}`.
- **Executed Command**: `$env:MARKETMATE_LIVE_AI_TEST="1"; pytest tests/test_live_integration.py -k test_live_gemini -v` → **1 passed in 35.82s**:
  - Live 5-day structured campaign plan (`generation_source == "ai_generated"`, 3 segments, 5 daily activities, 3 content assets).
  - Live Hindi Instagram caption (`generation_source == "ai_generated"`, Devanagari copy + hashtags).
  - Live evidence-based performance recommendations (`generation_source == "ai_generated"`, `last_verified_model == "gemini-3.5-flash-lite"`).
- **Live Latency Benchmark (`benchmark_suite.py --live-ai`)**:
  - Live API cache miss: **`11,676.53 ms`**
  - Tenant-isolated cache hit: **`0.126 ms`**

---

## 3. Live Two-Account RLS & Full Business Workflow — PENDING TEST ACCOUNTS

Probing `GET /auth/v1/settings` confirmed `disable_signup: False` and `mailer_autoconfirm: False` (email confirmation required for new sign-ups). No authorized test account credentials (`MARKETMATE_TEST_EMAIL`, `MARKETMATE_TEST_EMAIL_B`) are set in this local environment, so live two-account authenticated CRUD and cross-user isolation could not yet execute without bypassing authentication.

### Exact Operator Instructions to Execute Live Two-Account RLS & Full Workflow Verification

1. In **Supabase Dashboard → Authentication → Users → Add user → Create new user** (with **Auto Confirm User** enabled), create two isolated test accounts:
   - Account A: e.g., `qa-owner-a@marketmate-test.local` (strong password)
   - Account B: e.g., `qa-owner-b@marketmate-test.local` (strong password)
2. Run the full live end-to-end integration test (ZERO mocks — exercises sign-in, `/api/health`, business & product persistence, live Gemini campaign generation, atomic `save_campaign_bundle`, profit-safe offer save + unsafe 422 rejection, first-party tracking link, public promo page redaction, deduped visit, CTA click vs confirmed redemption separation, analytics persistence, recommendations snapshot, Account B 404 cross-user isolation, and automatic cleanup):
   ```powershell
   cd backend
   $env:MARKETMATE_LIVE_TEST="1"
   $env:MARKETMATE_TEST_EMAIL="<account-a-email>"
   $env:MARKETMATE_TEST_PASSWORD="<account-a-password>"
   $env:MARKETMATE_TEST_EMAIL_B="<account-b-email>"
   $env:MARKETMATE_TEST_PASSWORD_B="<account-b-password>"
   $env:MARKETMATE_REQUIRE_LIVE_AI="1"
   .\.venv\Scripts\python.exe -m pytest tests/test_live_integration.py -v
   ```
3. Unset those temporary environment variables immediately after the test completes; never commit them.
