# MarketMate AI

**Your business. Smarter marketing.**

MarketMate AI is a full-stack AI-powered digital marketing assistant built for Indian small businesses (cafés, restaurants, boutiques, salons, local retailers, home-based businesses, and local service providers).

## Architecture & Stack
- **Frontend**: React, TypeScript (strict), Vite, Tailwind CSS, Lucide icons, Recharts, React Router, `@supabase/supabase-js`, locally bundled `@fontsource-variable/inter`.
- **Backend**: Python FastAPI, Uvicorn, Pydantic, HTTPX, PyJWT[crypto].
- **Database & Auth**: Supabase PostgreSQL (Free plan) with Row Level Security (RLS) and version-controlled SQL migrations in `supabase/migrations/`.
- **AI**: Server-side provider-independent adapter targeting free-tier Gemini (`gemini-2.5-flash`) with deterministic fallback templates.

## Local Setup

### 1. Configure Environment Variables
Copy the example templates (never commit real `.env` files):
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```
Fill in your Supabase Free project URL and publishable key when ready. The application starts cleanly even when Supabase or Gemini credentials are unconfigured.

### 2. Install Dependencies
```powershell
# Backend (Python virtual environment)
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt

# Frontend
npm install --prefix frontend
```

### 3. Apply Supabase Migrations
Apply the SQL files in `supabase/migrations/` in order against your Supabase Free project SQL Editor (or Supabase CLI):
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_and_grants.sql`

## Running Locally

### Development Mode (Two terminals)
Terminal 1 — FastAPI backend (`http://127.0.0.1:8000`):
```powershell
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```
Terminal 2 — Vite frontend (`http://127.0.0.1:5173`, proxies `/api` to FastAPI):
```powershell
npm run dev --prefix frontend
```

### Single-Process Production Mode
Build the React app and serve both frontend and `/api/*` from FastAPI (`http://127.0.0.1:8000`):
```powershell
npm run build --prefix frontend
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

## Verification & Testing Commands
```powershell
# Backend lint & tests
backend\.venv\Scripts\ruff.exe check backend\app backend\tests
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend typecheck, lint, unit tests, and build
npm run typecheck --prefix frontend
npm run lint --prefix frontend
npm run test --prefix frontend
npm run build --prefix frontend

# Playwright E2E smoke test (runs against production FastAPI server)
npx --prefix frontend playwright test --config frontend/playwright.config.ts
```

## Known Stage 00 Limitations
- Live Supabase credentials are not yet configured in local `.env` files, so live DB connectivity and cross-user RLS execution tests remain pending until a Supabase Free project is connected.
- Business profile CRUD, product catalog, live AI generation, smart offers, and analytics belong to Stages 01–04 and are intentionally marked as pending in the UI.
