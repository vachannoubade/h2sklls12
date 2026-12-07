# MarketMate AI — Project State

**Current Stage**: Stage 01 — Supabase Configuration, Authentication, Business Onboarding & Product Catalog CRUD
**Stage Status**: PASS (Supabase live API & ES256 JWKS connected; SQL migrations `0001` & `0002` reviewed and ready for one-click execution in Supabase SQL Editor)
**Last Updated**: 2026-12-07

## Implemented Functionality (Stages 00–01)
- **Live Supabase Configuration**:
  - Dedicated project `kqfcinsdtruxbtnyepwf` (`https://kqfcinsdtruxbtnyepwf.supabase.co`) configured in untracked `backend/.env` and `frontend/.env` using only the publishable key.
  - Verified live `/auth/v1/health` (`connected`) and `/auth/v1/.well-known/jwks.json` (`ES256` P-256 asymmetric JWT signing key `kid: 4d110e7e-90e7-4164-beaa-b19ec3c2e8ee`).
  - Cached `PyJWKClient` in `SupabaseTokenVerifier` (`backend/app/auth/verifier.py`) for sub-millisecond asymmetric ES256 token verification without exposing or requiring a JWT secret.
  - `GET /api/health` now also probes PostgREST `schema_ready` (`true` once migrations run, `false` when `PGRST205` indicates migrations are pending).
- **Database Migrations & Verification SQL (`supabase/`)**:
  - Reviewed `supabase/migrations/0001_initial_schema.sql` (all 10 tables, UUID PKs, integer paise, composite same-business FKs, `updated_at` triggers).
  - Reviewed and enhanced `supabase/migrations/0002_rls_and_grants.sql` (all 10 tables RLS enabled, 40 ownership policies, `anon` revoked, `authenticated` granted, plus `NOTIFY pgrst, 'reload schema';`).
  - Added `supabase/verify_stage01_schema.sql` to verify all 10 tables, RLS flags, 40 policies, and grants in the Supabase SQL Editor.
- **Backend Business & Product CRUD (`backend/app/`)**:
  - `GET/POST /api/businesses`, `GET/PUT /api/businesses/{business_id}` with strict Pydantic validation (`extra="forbid"`, `StrictInt` paise, `owner_id` derived exclusively from verified JWT).
  - `GET/POST /api/products`, `PUT/DELETE /api/products/{product_id}` forwarding user Bearer token to Supabase PostgREST for RLS enforcement and computing `unit_gross_profit_paise` and `unit_gross_margin_pct` deterministically in Python.
- **Frontend Auth, Onboarding & Product Catalog (`frontend/src/`)**:
  - `ProtectedRoute`, `AuthContext` (sign-in, sign-up, logout, session persistence, expired-session handling, resend verification email).
  - `BusinessContext` + live workspace switcher in `AppShell`, live workspace overview summary in `OverviewPage`, and full `BusinessProfilePage` (`BusinessProfileForm` + responsive desktop/mobile `ProductCatalogSection` with deterministic string-to-paise parsing `parseInrToPaise`).

## Verified Results
- Backend Ruff lint: PASS (`All checks passed!`)
- Backend Pytest: PASS (13/13 tests, including ES256 asymmetric JWT verification, CRUD, paise validation, cross-user RLS isolation, and `SCHEMA_MIGRATION_REQUIRED` handling)
- Frontend TypeScript (`tsc -b --noEmit`): PASS
- Frontend ESLint: PASS (0 errors, 0 warnings)
- Frontend Vitest: PASS (3/3 tests)
- Frontend Production Build: PASS (`dist/assets/index-*.js` 601.68 kB, 0 secret leaks)
- Playwright E2E Smoke & Responsive UI Verification: PASS (2/2 tests — live `/api/health` connected to Supabase, `401` protected API checks, auth redirect, desktop & mobile Business Profile + Product Catalog rendering with zero horizontal overflow and zero console errors)

## Action Required Before Live Persistence Demo (No Supabase MCP Installed)
- Because no Supabase MCP server/admin database credential is present in this environment (and publishable keys rightly cannot execute DDL), execute `supabase/migrations/0001_initial_schema.sql` followed by `supabase/migrations/0002_rls_and_grants.sql` in the Supabase SQL Editor (`https://supabase.com/dashboard/project/kqfcinsdtruxbtnyepwf/sql/new`), then run `supabase/verify_stage01_schema.sql`.
- Optional hackathon demo tip: Supabase project `kqfcinsdtruxbtnyepwf` currently has `mailer_autoconfirm: false` (email confirmation required on sign-up). Either confirm new users via inbox / Dashboard → Authentication → Users, or toggle "Confirm email" off in Authentication → Providers → Email for instant demo sign-ups.

## Exact Next-Stage Scope (Stage 02 — 45 min)
1. Configure server-side `GEMINI_API_KEY` (free-tier `gemini-2.5-flash`) with deterministic fallback templates when unavailable/rate-limited.
2. Implement Customer Segmentation (`customer_segments`, explicitly marked `ai_inferred` / `fallback_template` / `user_provided`), Campaign Generation (`campaigns`, `campaign_products`, `campaign_activities`), and Content Studio (`generated_contents` in English, Hindi, and Marathi).
3. Build `Customer insights`, `Campaigns`, and `Content studio` UI modules wired to persistent business & product context.
