# MarketMate AI — Live Integration Verification Report

**Date**: 2026-12-08
**Release Branch**: `main` (fast-forwarded from `competition-hardening`)

This report records exact executed live verification results against external cloud services (`kqfcinsdtruxbtnyepwf.supabase.co` and `generativelanguage.googleapis.com`) with zero mocks and distinguishes verified live checks from remaining operator-gated cloud hosting steps.

---

## 1. Live Supabase Schema, RLS & Public RPC Verification — VERIFIED LIVE

Probed `https://kqfcinsdtruxbtnyepwf.supabase.co` after the operator executed `supabase/apply_all_migrations.sql`:

| Check | Live Result | Meaning |
|---|---|---|
| `GET /auth/v1/health` | **HTTP 200** | Supabase Auth service healthy |
| `GET /auth/v1/.well-known/jwks.json` | **HTTP 200** (1 ES256 key) | Asymmetric JWT verification active |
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

## 2. Live Two-Account RLS & Full Business Workflow — VERIFIED LIVE (ZERO MOCKS)

Executed by the operator on verified checkpoint `c3a07db` against live Supabase Auth, live PostgreSQL (`kqfcinsdtruxbtnyepwf.supabase.co`), and live Google Gemini (`gemini-3.5-flash-lite`) using two separate authorized test accounts (`MARKETMATE_LIVE_TEST=1`, `MARKETMATE_REQUIRE_LIVE_AI=1`):

- **Executed Result**: **`1 passed, 2 deselected in 40.72 seconds`** (ZERO mocks).
- **Verified End-to-End Flow**:
  1. Authenticated sign-in for Account A and Account B via Supabase Auth (`/auth/v1/token`).
  2. Live `/api/health` confirmed `db_ready: true`, `schema_ready: true`, `ai_ready: true`.
  3. Created isolated Account A business & product (`selling_price_paise=12000`, `variable_cost_paise=4500`).
  4. Generated live Gemini campaign plan, saved atomically via `save_campaign_bundle` RPC, and generated promotional copy.
  5. Simulated and saved profitable offer (`1000` bps discount → `10800` paise final price, `6300` paise gross profit, `58.33%` gross margin) and confirmed unsafe loss-making discount rejection (`HTTP 422`).
  6. Created first-party public tracking link, verified public promo page redaction (no private cost/owner fields), recorded deduplicated `page_visit` and `cta_click` events (confirming clicks do NOT count as sales), and recorded owner-confirmed redemption (`10800` paise revenue, `6300` paise contribution).
  7. Verified analytics persistence, recommendation snapshot generation, reload persistence, **Account B cross-user RLS denial (`HTTP 404` / empty lists across businesses, campaigns, tracking, and redemptions)**, and automatic cleanup of all isolated test records.
- **Release Gate Hardening**: `backend/tests/test_live_integration.py` now explicitly fails (`pytest.fail`) when `MARKETMATE_LIVE_TEST=1` is run without `MARKETMATE_TEST_EMAIL_B` / `MARKETMATE_TEST_PASSWORD_B`, ensuring cross-user isolation can never be silently skipped during release verification.

---

## 3. Live Google Gemini Verification — VERIFIED LIVE (ZERO MOCKS)

- **Model**: `gemini-3.5-flash-lite` with `thinkingConfig: {"thinkingLevel": "minimal"}`.
- **Executed Command**: `$env:MARKETMATE_LIVE_AI_TEST="1"; pytest tests/test_live_integration.py -k test_live_gemini -v` → **1 passed in 35.82s**:
  - Live 5-day structured campaign plan (`generation_source == "ai_generated"`, 3 segments, 5 daily activities, 3 content assets).
  - Live Hindi Instagram caption (`generation_source == "ai_generated"`, Devanagari copy + hashtags).
  - Live evidence-based performance recommendations (`generation_source == "ai_generated"`, `last_verified_model == "gemini-3.5-flash-lite"`).
- **Live Latency Benchmark (`benchmark_suite.py --live-ai`)**:
  - Live API cache miss: **`11,676.53 ms`**
  - Tenant-isolated cache hit: **`0.126 ms`**

---

## 4. Public Cloud Hosting Status (Honest Disclosure)

- Single-origin free deployment is configured and verified locally (`render.yaml`, `Procfile`, `docs/DEPLOYMENT.md`, dynamic `window.location.origin` Supabase Auth redirects, SPA deep links, `/api/*`, `/p/:slug`, immutable `/assets/*` caching).
- No Render/Vercel/Fly cloud credential token is authenticated in this local environment, and zero paid billing is permitted; therefore public HTTPS hosting awaits one-click operator deployment via the Render Free Blueprint in [docs/DEPLOYMENT.md](../DEPLOYMENT.md).
