# MarketMate AI — Project State

**Current Stage**: Stage 00 — Foundation, Design System and Supabase Integration
**Stage Status**: PASS (with external Supabase & Gemini credentials unconfigured locally; live DB/auth checks pending credentials)
**Last Updated**: 2026-12-07

## Implemented Functionality (Stage 00)
- **Repository & Environment**: Single Git repository (`main`), `.gitignore`, `.env.example`, `backend/.env.example`, `frontend/.env.example`, Python 3.14.6 venv (`backend/.venv`), Node v24.16.0 / npm 11.13.0.
- **Database Schema & RLS (`supabase/migrations/`)**:
  - `0001_initial_schema.sql`: All 10 tables (`businesses`, `products`, `customer_segments`, `campaigns`, `campaign_products`, `campaign_activities`, `generated_contents`, `offers`, `performance_records`, `recommendations`) with integer paise, basis points, composite same-business FKs, and `updated_at` triggers.
  - `0002_rls_and_grants.sql`: RLS enabled on all 10 tables, `anon` revoked, `authenticated` granted, `is_business_owner()` and `is_campaign_owner()` helpers, `SELECT/INSERT/UPDATE/DELETE` ownership policies.
- **Backend (`backend/`)**:
  - FastAPI app (`app/main.py`) with `RequestIdMiddleware`, CORS, centralized exception handlers (`ApiError` / `ApiSuccess` envelopes), and single-process production static serving for `frontend/dist/`.
  - `GET /api/health`: Live status, Python version, uptime, Supabase connectivity/mode, and AI provider readiness.
  - `GET /api/auth/me` + `SupabaseTokenVerifier`: Cryptographic JWT verification (JWKS asymmetric + optional HS256 secret), rejecting missing/malformed/expired tokens with `401`.
  - Deterministic money/analytics foundation (`app/domain/money.py`, `app/analytics/contracts.py`) and AI provider boundary (`app/ai/provider.py`).
- **Frontend (`frontend/`)**:
  - React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4 + locally bundled `@fontsource-variable/inter`.
  - Calm SaaS design system (`#F8F9FB` canvas, `#FFFFFF` surface, `#171717` ink, `#166534` green accent), original SVG `BrandMark`, responsive `AppShell` (232px desktop sidebar + mobile drawer), honest empty `OverviewPage`, `SettingsPage` diagnostics, `LoginPage`, `RegisterPage`, and `PendingModulePage` for unimplemented modules.

## Verified Results
- Backend Ruff lint: PASS (`All checks passed!`)
- Backend Pytest: PASS (9/9 tests)
- Frontend TypeScript (`tsc -b --noEmit`): PASS
- Frontend ESLint: PASS
- Frontend Vitest: PASS (2/2 tests)
- Frontend Production Build: PASS (`dist/assets/index-*.js` 567.66 kB, zero secret leakage verified)
- Playwright E2E Smoke Test: PASS (2/2 tests — desktop overview, health integration, navigation, 401 auth rejection, mobile zero horizontal overflow & drawer, zero console errors)

## Exact Blockers / Unconfigured External Services
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` are not yet populated in local `.env` files, so live Supabase migration execution, live auth round-trips, and cross-user RLS verification could not be executed against a live project yet.
- `GEMINI_API_KEY` is not yet configured (server starts gracefully in `fallback_only` mode).

## Exact Next-Stage Scope (Stage 01 — 35 min)
1. Connect live Supabase Free project credentials in `backend/.env` and `frontend/.env` and apply `0001_initial_schema.sql` & `0002_rls_and_grants.sql`.
2. Verify live Supabase registration/login/logout, protected routes, and cross-user RLS isolation.
3. Implement Business Profile onboarding & CRUD (`GET/POST/PUT /api/businesses`) and Product Catalog CRUD (`GET/POST/PUT/DELETE /api/products`) with integer paise conversion and validation.
4. Build the `Business profile` UI page and wire the workspace indicator in `AppShell` to the real business record.
