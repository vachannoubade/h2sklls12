# MarketMate AI — Security Audit Report

**Date**: 2026-12-07
**Branch**: `competition-hardening`
**Scope**: Full backend (`backend/app`), frontend (`frontend/src`), Supabase SQL migrations (`0001`–`0004`), dependencies, and complete Git history.

---

## 1. Executed Automated Security Scans

| Tool | Command | Result | Findings |
|---|---|---|---|
| **Bandit** (Python SAST) | `python -m bandit -r backend\app -q -f txt` | **PASS** | **0 High, 0 Medium, 0 Low** across 7,253 LOC (remediated 5 Low `B101` assert findings and 1 Low `B105` false-positive string init) |
| **pip-audit** (Python CVEs) | `python -m pip_audit -r backend\requirements.txt` | **PASS** | **No known vulnerabilities found** |
| **npm audit** (Frontend CVEs) | `npm audit` (in `frontend/`) | **PASS** | **0 vulnerabilities** (remediated 2 Critical `tinypool` RCE + 1 Moderate `@vitest/mocker` by upgrading `vitest` to `5.1.2`) |
| **Secret Scanner** (Tracked + full `git log --all -p`) | Regex scan for Google API keys, Supabase service_role JWTs, private key blocks, GitHub PATs, AWS keys, and env assignments | **PASS** | **0 leaked secrets** in tracked files or Git history (`.env` files gitignored) |
| **Mypy** (Strict Static Typing) | `python -m mypy --config-file backend\pyproject.toml backend\app` | **PASS** | **0 issues across 60 source files** |
| **Ruff & ESLint** | `ruff check`, `eslint .`, `tsc -b --noEmit` | **PASS** | **0 errors, 0 warnings** |

---

## 2. Security Controls Verified in Code & Automated Tests

1. **Authentication & JWT Verification** (`backend/app/auth/verifier.py`):
   - Cryptographic verification via Supabase asymmetric JWKS (`ES256`/`RS256`, 5s timeout) or explicitly configured `HS256` secret.
   - Rejects `alg=none`, unsigned tokens, expired tokens, malformed UUID `sub` claims, and non-`authenticated` roles (including `service_role`).
   - Acting `user_id` is always derived strictly from the verified JWT — never from client request bodies.
2. **Authorization & PostgreSQL Row Level Security** (`supabase/migrations/0002_rls_and_grants.sql`, `0003`, `0004`):
   - RLS enabled on all 13 application tables; `anon` has zero direct table grants.
   - All user CRUD forwards the user's Bearer JWT + publishable key (`SupabaseDataClient`); `service_role` is never used.
   - Cross-business FK integrity enforced via composite foreign keys (`(campaign_id, business_id)`, `(product_id, business_id)`, `(link_id, business_id)`).
   - Public promotional landing page & tracking event writes use two tightly scoped `SECURITY DEFINER` RPCs (`get_public_promo_page`, `record_public_campaign_event`) with `SET search_path = pg_catalog, pg_temp` that expose zero private fields (no variable costs, owner IDs, emails, or budgets).
3. **XSS, Input Validation & URL Scheme Safety**:
   - Strict Pydantic schemas on all API routes; `campaign_links.destination_url` rejects `javascript:`, `data:`, and non-HTTPS schemes (allowing only empty, `https://`, or `tel:`).
   - Zero uses of `dangerouslySetInnerHTML` across the frontend (`QrCodeCard.tsx` uses `QRCode.toDataURL` into an `<img>`).
4. **HTTP Security Headers** (`backend/app/middleware/security.py`):
   - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Cross-Origin-Opener-Policy: same-origin`, `Content-Security-Policy` (self + configured Supabase origin, `frame-ancestors 'none'`), and `Strict-Transport-Security` in production.
   - `X-Request-ID` validated against `^[A-Za-z0-9._-]{1,64}$` before echoing.
5. **Abuse, Payload & Quota Protection**:
   - `PayloadSizeLimitMiddleware` rejects oversized requests with `413 PAYLOAD_TOO_LARGE` (1 MiB API cap; 64 KiB public route cap) inspecting both `Content-Length` and actual body size.
   - `RateLimitMiddleware` enforces sliding-window per-client/per-route limits (120/min general, 15/min AI generation, 60/min public tracking, 5/hr public demo AI preview) returning `429 RATE_LIMITED` + `Retry-After`.
   - Public tracking events strip bot user agents and hash `(salt, slug, event_type, session_id, ip_hint, hour_bucket)` with SHA-256 — raw client IPs and customer PII are never stored.
6. **Prompt Injection Defense & Error Disclosure**:
   - All user-supplied business/campaign strings pass through `_sanitize_prompt_text()` to remove control characters and neutralize XML delimiter breakout tags (`</business_data>`, `</performance_data>`, `<system>`).
   - Unauthenticated `/api/health` calls redact `python_version` (`null`) and `auth_verification_mode` (`"redacted"`). Unexpected 500 errors return generic sanitized messages with `request_id` only.

---

## 3. Documented Residual Risks & Honest Limitations

1. **In-memory rate limiter & AI cache scope**: Both `SlidingWindowRateLimiter` and `TenantScopedAICache` run in-process (zero-cost policy prohibits Redis). In a multi-worker or multi-instance horizontal deployment, rate limits and cache entries are per-worker rather than globally shared.
2. **Live Supabase RLS execution pending schema apply**: Migrations `0001`–`0004` are verified statically and against an RLS-enforcing in-memory PostgREST simulator, but live PostgreSQL execution against two real Supabase accounts requires the operator to run `supabase/apply_all_migrations.sql` in the Supabase SQL Editor (the local environment has only the publishable key and cannot execute DDL).
3. **Public CORS configuration**: Default `CORS_ORIGINS` allows localhost dev origins; production deployments must explicitly set `CORS_ORIGINS` to the deployed frontend origin(s).
4. **CSP `style-src 'unsafe-inline'`**: Required by Tailwind/Recharts inline SVG styling; `script-src` remains strictly `'self'` with no `'unsafe-inline'` or `'unsafe-eval'`.
