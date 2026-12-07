# MarketMate AI

**Your business. Smarter marketing.**

MarketMate AI is a full-stack AI-assisted digital marketing workspace for Indian small businesses (cafés, restaurants, boutiques, salons, local retailers, home-based businesses, and local service providers). It plans campaigns, writes channel-specific content, protects margins with deterministic offer maths, and explains performance in plain language.

## Stage 07 status: PARTIAL

The application code, migrations, backend tests, frontend tests, and mocked browser tests are implemented and passing locally. The live acceptance gate is **not fully met in this environment** because:

- the Supabase project `kqfcinsdtruxbtnyepwf` has not had migrations `0001`–`0003` applied, so `public.businesses` currently returns `PGRST205`; and
- `GEMINI_API_KEY` is not configured, so AI generation honestly falls back to deterministic templates.

Until those two operator steps are completed, live sign-up/sign-in data flows, live RLS writes, and live Gemini generation remain unverified. The backend `/api/health` endpoint reports `readiness: "blocked"` or `"degraded"` accordingly instead of claiming the app is fully ready.

See `docs/reports/STAGE_07_AUDIT.md` for confirmed defects, fixes, and test evidence.

## Stack

- **Frontend**: React, TypeScript (strict), Vite, Tailwind CSS, shadcn-style primitives, Lucide icons, Recharts, React Router, `@supabase/supabase-js`, locally bundled `@fontsource-variable/inter`.
- **Backend**: Python FastAPI, Uvicorn, Pydantic, HTTPX, PyJWT[crypto].
- **Database & Auth**: Supabase PostgreSQL (Free plan), Supabase Auth, Row Level Security (RLS), version-controlled SQL migrations in `supabase/migrations/`.
- **AI**: Server-side Gemini adapter targeting the free-tier `gemini-2.5-flash` model, with bounded timeouts, one structured validation pass, and deterministic English/Hindi/Marathi fallback templates when live AI is unavailable.
- **Testing**: Pytest, Vitest, Playwright.

No paid services, paid templates, or paid AI models are used. The intended additional spend is **₹0**.

## Features

1. **Auth, onboarding & product catalog** — Supabase email/password auth, protected routes, workspace switching, strict integer-paise pricing and unit-margin calculation.
2. **AI + fallback campaign planner** — one structured Gemini request, Pydantic validation, explicit `ai_generated` / `fallback_template` labelling, and an atomic campaign-bundle save.
3. **Customer insights** — audience hypotheses explicitly labelled `ai_inferred` or `fallback_template`, never presented as verified research.
4. **Content studio** — Instagram captions, Reel hooks, and WhatsApp messages in English, Hindi, and Marathi, with copy/save/regenerate controls.
5. **Profit protection & smart offers** — integer-paise and basis-point maths, conservative discount caps, and server-side rejection of unsafe or loss-making offers.
6. **Analytics & improvement intelligence** — manual daily performance records, safe zero-denominator KPIs, responsive Recharts graphs, and deterministic recommendations that separate observed facts from suggested experiments.
7. **Confirmation-gated sample café** — an optional demo workspace whose performance rows are stored with `data_source = "demo"` and excluded from genuine analytics by default.

### Genuine vs demo analytics

Analytics requests default to `include_demo=false`; demo rows are counted separately (`demo_record_count`, `excluded_demo_count`) rather than silently mixed into genuine KPIs. The dashboard only includes demo data when the user explicitly opts in, and the UI labels that scope.

## Security model

- The browser holds only the Supabase URL and publishable key. It never receives the Gemini key, JWT secret, or `service_role` key.
- FastAPI verifies every protected request's `Authorization: Bearer` JWT cryptographically (issuer, audience, expiry, signature, `role = authenticated`, UUID subject) and derives the acting user from that token. A `user_id` in a request body is never trusted.
- User CRUD is forwarded to the Supabase Data API with the user's own bearer token, so PostgreSQL RLS remains authoritative. `service_role` is not used for ordinary user CRUD, and RLS is never disabled to make a query pass.
- Money is stored as integer paise; discount rates as integer basis points. Financial calculations never depend on LLM output or floating point.
- The schema readiness probe (`marketmate_schema_status()`) is data-free and returns only table/RLS metadata.
- Campaign saves use the `save_campaign_bundle(jsonb)` PostgREST RPC, which runs `SECURITY INVOKER` so the caller's identity and RLS apply, and commits all child rows in one transaction.

## Local setup

### 1. Prerequisites

- Python 3.12+ (the local environment uses 3.14).
- Node.js 20+ and npm.
- A Supabase Free project, if you want live database/auth behaviour.
- A free-tier Gemini API key, if you want live AI generation. The app works without one.

### 2. Environment variables

Copy the examples and fill in values locally. Never commit real `.env` files.

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Backend (`backend/.env`):

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Public anon/publishable key |
| `SUPABASE_JWT_ISSUER` | Optional; defaults to `${SUPABASE_URL}/auth/v1` |
| `SUPABASE_JWT_AUDIENCE` | Defaults to `authenticated` |
| `SUPABASE_JWKS_URL` | Optional; defaults to `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` |
| `SUPABASE_JWT_SECRET` | Optional legacy HS256 fallback only |
| `GEMINI_API_KEY` | Optional server-side free-tier key; keep private |
| `AI_MODEL` | Defaults to `gemini-2.5-flash` |
| `AI_TIMEOUT_SECONDS`, `AI_OVERALL_TIMEOUT_SECONDS`, `AI_MAX_RETRIES` | Bounded AI timeouts/retries |

Frontend (`frontend/.env`): only `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY`. Do not put secrets in `VITE_*` variables.

### 3. Install dependencies

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
npm install --prefix frontend
```

### 4. Apply Supabase migrations

Run these files **in order** in the Supabase SQL Editor for your project (or with an authorized Supabase CLI session):

1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_and_grants.sql`
3. `supabase/migrations/0003_atomic_campaign_bundle.sql`

`0003` adds the atomic campaign-save RPC and the data-free schema status RPC, and ends with `NOTIFY pgrst, 'reload schema'`. The application requires all three files. The publishable key cannot run DDL, so this step needs the SQL Editor or an authorized management credential.

Verify by opening `GET /api/health` after signing in: a fully configured environment should report `schema_status: "ready"`, `schema_ready: true`, and `authenticated_crud: "verified"`. `unverified` is not treated as ready.

### 5. Create an account

Use the app's sign-up screen (or Supabase Auth) to create an email/password account, then create a business workspace and product catalog in the UI.

## Running locally

### Development mode (two terminals)

Terminal 1 — FastAPI at `http://127.0.0.1:8000`:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

Terminal 2 — Vite at `http://127.0.0.1:5173` (proxies `/api` to FastAPI):

```powershell
npm run dev --prefix frontend
```

### Single-process production mode

Build the frontend, then serve the static bundle and `/api/*` from FastAPI:

```powershell
npm run build --prefix frontend
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

## Verification

Run these from the repository root.

```powershell
# Backend lint + tests
backend\.venv\Scripts\python.exe -m ruff check backend\app backend\tests backend\scripts
backend\.venv\Scripts\python.exe -m pytest backend\tests -q

# Frontend typecheck, lint, unit tests, production build
npm run typecheck --prefix frontend
npm run lint --prefix frontend
npm run test --prefix frontend
npm run build --prefix frontend
```

### Test suites: what they do and do not prove

- **Pytest** (`backend/tests/`) covers JWT verification, schema-probe classification (including 401/403/404), demo-row exclusion, analytics maths, product-link updates, null metric rejection, atomic bundle rollback, and live-test guardrails. Most integration tests use an in-memory fake of the PostgREST surface; they do not prove live Supabase/RLS behaviour.
- **Vitest** (`frontend/src/**/*.test.tsx`) renders the app shell with stubbed network calls. It checks UI wiring, not live data.
- **Playwright** (`frontend/tests/e2e/ui-mocked.spec.ts`) has two tests. The first checks the real local FastAPI `/api/health` and the protected-API rejection path. The second injects a synthetic Supabase session and intercepts workspace API responses to verify responsive layout, charts, and navigation. **It is a UI-state test, not a live auth/RLS/DB proof.** Screenshots are written to gitignored `frontend/test-results/mocked-ui-screenshots/`.

### Optional live integration test

`backend/tests/test_live_integration.py` is skipped by default. It uses the real Supabase project from `backend/.env`, signs in through Supabase Auth, and exercises the real FastAPI app and live PostgreSQL under RLS. It creates and best-effort deletes its own records.

Use a dedicated test account. Do not point it at a production workspace.

```powershell
$env:MARKETMATE_LIVE_TEST = "1"
$env:MARKETMATE_TEST_EMAIL = "your-test-account@example.com"
$env:MARKETMATE_TEST_PASSWORD = "your-test-password"
# Optional: second account to prove cross-user RLS denial
# $env:MARKETMATE_TEST_EMAIL_B = "second-test-account@example.com"
# $env:MARKETMATE_TEST_PASSWORD_B = "second-password"
# Optional: fail instead of accepting deterministic fallback
# $env:MARKETMATE_REQUIRE_LIVE_AI = "1"

backend\.venv\Scripts\python.exe -m pytest backend\tests\test_live_integration.py -v
```

The test asserts schema readiness, authenticated reads, business/product creation, campaign generation, the atomic RPC save, campaign activation with correct `product_ids`, a genuine-only analytics read after a manual performance insert, and (with a second account) cross-user 404 denial. It requires migrations `0001`–`0003` to be applied first.

### Performance benchmark

The deterministic analytics engine has a local CPU benchmark so performance claims are reproducible:

```powershell
$env:PYTHONPATH = "backend"
backend\.venv\Scripts\python.exe backend\scripts\benchmark_analytics.py --rows 10000 --runs 5
```

This measures synthetic in-memory aggregation only — not network, Supabase, or browser performance. The Stage 07 audit records the measured result.

## Known limitations

- **Live schema is not applied in this workspace.** Direct REST checks return `PGRST205` for `public.businesses`; the operator must run the three migrations.
- **Live AI is not configured.** `GEMINI_API_KEY` is empty locally, so generation is labelled fallback. The configured model is `gemini-2.5-flash` but has not been live-verified here.
- **No live end-to-end acceptance claim.** The Playwright workspace test is mocked; only the health/protected-route checks hit the real backend.
- **Campaign RPC is not yet live-executed.** Its SQL is version-controlled and reviewed, but without DDL access it has not run against PostgreSQL. Apply migration `0003` and run the live integration test to verify it.
- **Demo data must be requested explicitly.** The sample café is confirmation-gated and its rows remain labelled `demo`. Genuine analytics excludes them by default.

## Documentation

- `docs/architecture/AI_CONTRACT.md`
- `docs/architecture/ANALYTICS_FORMULAS.md`
- `docs/architecture/DESIGN_SYSTEM.md`
- `docs/contracts/API.md`
- `docs/contracts/DATA_MODEL.md`
- `docs/reports/STAGE_07_AUDIT.md`
- `PROJECT_STATE.md`
