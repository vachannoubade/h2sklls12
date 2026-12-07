# MarketMate AI — Live Integration Verification Report

**Date**: 2026-12-07
**Branch**: `competition-hardening`

This report distinguishes clearly between live integrations **verified against external services** and live integrations **blocked by missing operator DDL access**.

---

## 1. Live Google Gemini Verification — VERIFIED (ZERO MOCKS)

- **Configured Model**: `gemini-3.5-flash-lite` (free-tier; probe confirmed `gemini-2.5-flash` and `gemini-2.5-flash-lite` now return HTTP 404 for new keys with Google directing callers to `models/gemini-3.5-flash-lite`).
- **Optimization Applied**: Configured `thinkingConfig: {"thinkingLevel": "minimal"}` for Gemini 3.x models, eliminating >25s timeouts and delivering structured JSON reliably.
- **Executed Verification Commands**:
  1. `GET https://generativelanguage.googleapis.com/v1beta/models` → **HTTP 200** (listed `models/gemini-3.5-flash-lite`, `models/gemini-3.5-flash`, etc.).
  2. `$env:MARKETMATE_LIVE_AI_TEST="1"; backend\.venv\Scripts\python.exe -m pytest backend\tests\test_live_integration.py -k test_live_gemini -v` → **1 passed in 35.82s**:
     - **5-day Structured Campaign Plan** (`Monsoon Cold Coffee Drive`): `generation_source == "ai_generated"`, validated 3 customer segment hypotheses, 5 daily channel activities, and 3 promotional content assets via strict Pydantic schemas.
     - **Hindi Instagram Caption** (`language="hi"`): `generation_source == "ai_generated"`, valid Devanagari promotional copy + 3–10 hashtags.
     - **Evidence-Based Performance Recommendations**: `generation_source == "ai_generated"`, strictly grounded in 3 measured campaign records, and verified runtime health tracker updated `last_verified_model == "gemini-3.5-flash-lite"`.
  3. `backend\scripts\benchmark_suite.py --live-ai`:
     - First call (live Gemini cache miss): **`11,676.53 ms`** (`Live AI (gemini-3.5-flash-lite)`).
     - Second call (tenant-isolated cache hit): **`0.126 ms`** (`Live AI (gemini-3.5-flash-lite) · cached`).

---

## 2. Live Local Full-Stack (FastAPI + Production Vite Build) — VERIFIED

- Executed `npx playwright test tests/e2e/public-and-a11y.spec.ts` against live `uvicorn app.main:app` serving `frontend/dist` with zero intercepted routes:
  - `GET /api/health` → **HTTP 200**, honest liveness/readiness separation, redacted public security internals (`python_version: null`, `auth_verification_mode: "redacted"`).
  - Unauthenticated `/api/auth/me`, `/api/businesses`, `/api/offers/simulate` → **HTTP 401**.
  - Public Landing (`/`), Interactive Demo (`/demo`), Public QR Promo (`/p/demo-monsoon-cold-coffee`), Login (`/login`), and Register (`/register`) rendered with **0 console errors**, **0 horizontal overflow on 390px mobile**, and **0 serious/critical axe-core WCAG 2.1 AA violations**.

---

## 3. Live Supabase Project Probe — PARTIAL / OPERATOR ACTION REQUIRED

Probed `https://kqfcinsdtruxbtnyepwf.supabase.co` over HTTPS:

| Probe | Result | Interpretation |
|---|---|---|
| `GET /auth/v1/health` | **HTTP 200** | Supabase Auth service is reachable |
| `GET /auth/v1/.well-known/jwks.json` | **HTTP 200** (1 ES256 key) | Asymmetric JWT verification material available |
| `GET /rest/v1/businesses` | **HTTP 404 (`PGRST205`)** | Public tables have not been created yet |
| `POST /rest/v1/rpc/marketmate_schema_status` | **HTTP 404 (`PGRST202`)** | Migrations `0001`–`0004` not applied yet |

### Exact Operator Steps to Complete Live Supabase & 2-Account RLS Proof

Because only the public `SUPABASE_PUBLISHABLE_KEY` is present in `backend/.env` (no `psql`, Supabase CLI token, or `service_role` key exists locally), DDL cannot be executed automatically:

1. Open the **Supabase SQL Editor** for project `kqfcinsdtruxbtnyepwf` and run `supabase/apply_all_migrations.sql` (which idempotently applies migrations `0001` through `0004` with RLS enabled on all 13 tables).
2. Confirm `GET /api/health` transitions from `readiness: "blocked"` to `schema_ready: true, schema_version: "0004"`.
3. Run the gated live 2-account RLS integration test with two test Supabase accounts:
   ```powershell
   $env:MARKETMATE_LIVE_TEST="1"
   $env:MARKETMATE_TEST_EMAIL="<account-a-email>"
   $env:MARKETMATE_TEST_PASSWORD="<account-a-password>"
   $env:MARKETMATE_TEST_EMAIL_B="<account-b-email>"
   $env:MARKETMATE_TEST_PASSWORD_B="<account-b-password>"
   $env:MARKETMATE_REQUIRE_LIVE_AI="1"
   backend\.venv\Scripts\python.exe -m pytest backend\tests\test_live_integration.py -v
   ```
4. For public deployment, deploy the single FastAPI service (serving `frontend/dist`) or split static frontend + FastAPI backend on free tiers (e.g., Render Free Web Service + Vercel/same-origin) with `APP_ENV=production`, `CORS_ORIGINS=<public-url>`, and `backend/.env` variables set in the hosting dashboard.
