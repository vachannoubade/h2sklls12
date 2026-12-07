# MarketMate AI — Security Audit Report

**Date**: 2026-12-08
**Release Branch**: `main` (fast-forwarded from `competition-hardening`)
**Scope**: Full backend (`backend/app`), frontend (`frontend/src`), Supabase SQL migrations (`0001`–`0004`), dependencies, adversarial HTTP/RLS analysis, and complete Git history.

---

## 1. Executed Automated Security Scans

| Tool | Command | Result | Findings |
|---|---|---|---|
| **Bandit** (Python SAST) | `python -m bandit -r backend\app -q` | **PASS** | **0 High, 0 Medium, 0 Low** across all backend application files |
| **pip-audit** (Python CVEs) | `python -m pip_audit --local` | **PASS** | **No known vulnerabilities found** (remediated `pip 26.1.2` `PYSEC-2026-3721` by upgrading venv `pip` to `26.3`) |
| **npm audit** (Frontend CVEs) | `npm audit` (in `frontend/`) | **PASS** | **0 vulnerabilities** (remediated 2 Critical `tinypool` RCE + 1 Moderate `@vitest/mocker` by upgrading `vitest` to `5.1.2`) |
| **Secret Scanner** (Tracked files + commit audit) | Pattern scan for Google API keys, Supabase `service_role` JWTs, private keys, PATs, AWS keys, and tracked `.env` files | **PASS** | **0 leaked secrets** in tracked files or Git history (`.env` files gitignored) |
| **Mypy** (Strict Static Typing) | `python -m mypy --config-file backend\pyproject.toml backend\app` | **PASS** | **0 issues across 60 source files** |
| **Ruff, ESLint & TypeScript** | `ruff check`, `eslint .`, `tsc -b --noEmit` | **PASS** | **0 errors, 0 warnings** |

---

## 2. Security Controls Verified in Code, Unit Tests & Live Cloud

1. **Authentication & JWT Verification** (`backend/app/auth/verifier.py`):
   - Cryptographic verification via Supabase asymmetric JWKS (`ES256`/`RS256`, 5s timeout) or explicitly configured `HS256` secret.
   - Rejects `alg=none`, unsigned tokens, expired tokens, malformed UUID `sub` claims, and non-`authenticated` roles (including `service_role`). Verified in `test_auth.py` and `test_invariants_and_coverage.py`.
   - Acting `user_id` is always derived strictly from the verified JWT — never from client request bodies.
2. **Authorization & Live PostgreSQL Row Level Security** (`supabase/migrations/0001`–`0004`):
   - RLS verified **LIVE** on all 13 application tables (`marketmate_schema_status()` confirmed `schema_version: "0004"`, 13/13 tables `rls_enabled: true`).
   - Direct `anon` REST queries to `businesses`, `campaign_links`, `campaign_events`, and `campaign_redemptions` returned **`HTTP 401 (42501 permission denied)`**.
   - Live two-account cross-user RLS verification (`test_live_integration.py`, zero mocks) **PASSED in 40.72s** confirming Account B cannot read or mutate Account A resources.
   - All user CRUD forwards the user's Bearer JWT + publishable key (`SupabaseDataClient`); `service_role` is never used.
   - Public promotional landing page & tracking event writes use two tightly scoped `SECURITY DEFINER` RPCs (`get_public_promo_page`, `record_public_campaign_event`) with `SET search_path = pg_catalog, pg_temp` that expose zero private fields (no variable costs, owner IDs, emails, or budgets).
3. **Adversarial Rate-Limit & Proxy-Header Hardening** (`backend/app/middleware/security.py`):
   - Hardened `_extract_client_key()` to use the **rightmost** `X-Forwarded-For` proxy hop combined with the transport `peer_host`, preventing clients from spoofing leftmost `X-Forwarded-For` headers to bypass sliding-window rate limits (verified by adversarial unit test `test_xff_spoofing_cannot_bypass_rate_limit`).
   - Invalid `Content-Length` headers return `400 INVALID_CONTENT_LENGTH`; oversized payloads return `413 PAYLOAD_TOO_LARGE` (1 MiB API cap; 64 KiB public route cap); unbounded client buckets are capped (`max_buckets`) with oldest-bucket eviction to prevent memory exhaustion.
4. **XSS, Input Validation & URL Scheme Safety**:
   - Strict Pydantic schemas on all API routes; `campaign_links.destination_url` rejects `javascript:`, `data:`, and non-HTTPS schemes at **both** Pydantic and PostgreSQL CHECK constraint levels (`^$|^https://|^tel:`).
   - Zero uses of `dangerouslySetInnerHTML` across the frontend (`QrCodeCard.tsx` uses `QRCode.toDataURL` into an `<img>`).
5. **HTTP Security Headers** (`backend/app/middleware/security.py`):
   - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cross-Origin-Opener-Policy: same-origin`, `Content-Security-Policy` (self + configured Supabase origin, `frame-ancestors 'none'`), and `Strict-Transport-Security` in production.
   - `X-Request-ID` validated against `^[A-Za-z0-9._-]{1,64}$` before echoing.
6. **Prompt Injection Defense & Error Disclosure**:
   - All user-supplied business/campaign strings pass through `_sanitize_prompt_text()` to remove control characters and neutralize XML delimiter breakout tags (`</business_data>`, `</performance_data>`, `<system>`).
   - Unauthenticated `/api/health` calls redact `python_version` (`null`) and `auth_verification_mode` (`"redacted"`). Unexpected 500 errors return generic sanitized messages with `request_id` only.

---

## 3. Direct Supabase PostgREST Bypass Analysis (Adversarial Threat Model)

Because `VITE_SUPABASE_PUBLISHABLE_KEY` is intentionally public in the browser for Supabase Auth, an adversarial authenticated user could call Supabase PostgREST directly with their own JWT, bypassing FastAPI:

- **Enforced at PostgreSQL DB layer (cannot be bypassed)**:
  - Multi-tenant ownership isolation via RLS (`owner_id = auth.uid()`, `is_business_owner()`, `is_campaign_owner()`) on all 13 tables.
  - Zero `anon` table access (all `anon` table privileges revoked).
  - Same-business referential integrity via composite foreign keys (`(campaign_id, business_id)`, `(product_id, business_id)`, `(link_id, business_id)`).
  - `campaign_links.destination_url` XSS regex constraint (`^$|^https://|^tel:`).
  - `campaign_events.event_type IN ('page_visit', 'cta_click', 'inquiry_intent')` constraint and `UNIQUE(link_id, event_type, dedupe_hash)` deduplication.
  - Non-negative integer paise and `0..10000` basis-point CHECK constraints across financial columns.
- **Enforced at FastAPI business-logic boundary only (honest residual risk)**:
  - Blocking loss-making offer saves (`final_price_paise < cost_snapshot_paise`) and disallowing `data_source = 'demo'` on ordinary manual performance writes are enforced by FastAPI service logic rather than PostgreSQL CHECK triggers. An authenticated attacker bypassing FastAPI could only insert malformed or demo-labelled records into **their own** workspace, never another user's workspace.

---

## 4. Documented Residual Risks & Honest Limitations

1. **In-memory rate limiter & AI cache scope**: Both `SlidingWindowRateLimiter` and `TenantScopedAICache` run in-process (zero-cost policy prohibits Redis). Single-worker deployments (e.g., Render Free tier `uvicorn --workers 1`) enforce limits consistently across all traffic; multi-worker deployments would enforce limits per worker.
2. **Public CORS configuration**: Default `CORS_ORIGINS` allows localhost dev origins; production deployments must explicitly set `CORS_ORIGINS` to the deployed frontend origin(s) (automated via `render.yaml`).
3. **CSP `style-src 'unsafe-inline'`**: Required by Tailwind/Recharts inline SVG styling; `script-src` remains strictly `'self'` with no `'unsafe-inline'` or `'unsafe-eval'`.
