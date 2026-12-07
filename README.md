# MarketMate AI

**Your business. Smarter marketing.**
An honest, profit-aware AI marketing platform built for Indian small and micro businesses (cafés, bakeries, boutiques, salons, local shops, and home businesses).

---

## 1. Problem Statement

Indian neighbourhood businesses spend ₹2,000–₹25,000/month promoting their products on Instagram and WhatsApp, yet face three recurring problems:
1. **Unprofitable discounting**: Arbitrary 20–40% discounts frequently wipe out unit gross profit because promotions are planned without unit variable-cost guardrails or break-even sales math.
2. **No practical execution or multilingual workflow**: Local agency retainers (₹15,000–₹35,000/month) are unaffordable, while generic chatbots lack INR catalog memory, Hindi/Marathi copy formatting, and structured multi-day schedules.
3. **Misleading attribution**: Ad tools and informal logs often conflate link clicks or WhatsApp taps with actual completed sales, hiding true campaign return.

MarketMate AI combines **deterministic Python unit economics**, **structured Google Gemini AI workflows**, **first-party QR/link tracking separated from owner-confirmed redemptions**, and **multi-tenant Supabase PostgreSQL Row Level Security** at **₹0 additional infrastructure cost**.

---

## 2. Deployment & Live Demo Status

- **Repository**: https://github.com/vachannoubade/h2sklls12 (hardening branch: `competition-hardening`)
- **Public Deployment URL**: *Pending operator deployment* (no public hosting account token is present in this local environment; production single-process FastAPI + Vite bundle is verified locally at `http://127.0.0.1:8000` with Lighthouse **91 Performance / 100 Accessibility / 100 Best Practices / 100 SEO**).
- **Live Google Gemini Integration**: **Verified live** (`gemini-3.5-flash-lite`, zero mocks — see [LIVE_VERIFICATION_REPORT.md](docs/reports/LIVE_VERIFICATION_REPORT.md)).
- **Live Supabase Database**: Auth & JWKS reachable (`HTTP 200`); public schema migrations (`0001`–`0004`) require one-time execution in the Supabase SQL Editor via `supabase/apply_all_migrations.sql`.

---

## 3. Verified Application Screenshots

*Captured by Playwright against the real local FastAPI server + production Vite build (`tests/e2e/public-and-a11y.spec.ts`):*

| Public Landing Page (`/`) | Interactive Public Sample Demo (`/demo`) |
|---|---|
| ![Public Landing Page](docs/reports/screenshots/live-landing-desktop.png) | ![Interactive Demo](docs/reports/screenshots/live-demo-desktop.png) |

| First-Party QR Promotional Landing Page (`/p/demo-monsoon-cold-coffee`) | Mobile Responsive Layout (390px) |
|---|---|
| ![Public QR Promo Page](docs/reports/screenshots/live-promo-qr-desktop.png) | ![Mobile Demo Layout](docs/reports/screenshots/live-demo-mobile.png) |

---

## 4. Core Features

1. **Business Profile & INR Product Catalog (`/business-profile`)**: Multi-workspace support; all selling prices and variable costs stored as exact integer **paise** (`1 INR = 100 paise`).
2. **AI + Fallback 7-Day Campaign Planner (`/campaigns`)**: Structured Google Gemini (`gemini-3.5-flash-lite`) JSON generation with Pydantic validation, pooled HTTP client, tenant-isolated caching, automatic deterministic fallback, and atomic PostgreSQL saves (`save_campaign_bundle`).
3. **Multilingual Content Studio (`/content-studio`)**: Instagram captions, Reel hooks, and WhatsApp broadcasts in **English, Hindi (हिन्दी), and Marathi (मराठी)**.
4. **Transparent Customer Insights (`/customer-insights`)**: Potential buyer segments explicitly tagged `ai_inferred` or `fallback_template`—never misrepresented as verified survey statistics.
5. **Profit Protection, Smart Offers & Break-Even Calculator (`/smart-offers`)**: Exact integer-paise discount caps, conservative rounding, server-side rejection of loss-making offers, and a **Campaign Contribution-Profit & Break-Even Sales Calculator** (`ceil(ad_spend / unit_contribution)`).
6. **First-Party Tracking Links, QR Codes & Confirmed Redemptions (`/analytics`, `/p/:slug`)**: Unique campaign promo pages with client-side downloadable SVG QR codes, privacy-safe SHA-256 hourly deduplicated visit/CTA/inquiry tracking (zero customer PII), bot filtering, and separate **owner-confirmed sale redemptions** (WhatsApp button clicks are never counted as completed sales).
7. **Python Analytics & Evidence-Based Recommendations (`/analytics`, `/overview`)**: Zero-denominator-safe KPIs, Recharts charts with WCAG-accessible data tables, default exclusion of labelled `demo` rows, and deterministic + live Gemini evidence-based improvement recommendations.
8. **Public Landing & Safe Isolated Demo (`/`, `/demo`)**: Evaluators can explore live Python calculators, QR promo links, multilingual copy previews (rate-limited), and sample analytics without accessing any private user workspace.

---

## 5. Architecture & Locked Tech Stack

- **Frontend**: React 19, TypeScript (strict), Vite 6, Tailwind CSS 4, Lucide icons, Recharts, React Router 7, `@supabase/supabase-js`, `@fontsource-variable/inter` (locally bundled, no external font CDN), `qrcode`.
- **Backend**: Single Python FastAPI application (`backend/app`), Uvicorn, Pydantic v2, pooled `httpx.AsyncClient`, `PyJWT[crypto]`, `GZipMiddleware`, sliding-window rate limiter, payload size limits, and defensive HTTP security headers.
- **Database**: Supabase PostgreSQL with Row Level Security enabled on all 13 tables (`supabase/migrations/0001`–`0004`), forwarding each authenticated user's Bearer JWT on every CRUD operation (never `service_role`).
- **AI**: Google Gemini (`gemini-3.5-flash-lite` free tier) with `thinkingLevel: "minimal"`, bounded deadlines, prompt-injection sanitization, Pydantic validation, tenant-isolated TTL/LRU cache, and deterministic English/Hindi/Marathi fallback.

---

## 6. Installation & Local Setup

### Prerequisites
- Python 3.12+ (tested on Python 3.14.6)
- Node.js 20+ / npm 10+
- A free-tier Supabase project and (optional) free-tier Google AI Studio Gemini API key

### 1. Apply Supabase SQL Migrations
Open the Supabase SQL Editor for your project and execute **`supabase/apply_all_migrations.sql`** (or run `0001_initial_schema.sql`, `0002_rls_and_grants.sql`, `0003_atomic_campaign_bundle.sql`, and `0004_live_marketing_tracking.sql` in order).

### 2. Configure Environment Files (never commit `.env`)
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`:
- `backend/.env`: set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `GEMINI_API_KEY`, `AI_MODEL=gemini-3.5-flash-lite`, `CORS_ORIGINS`.
- `frontend/.env`: set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (public values only — never place AI keys or `service_role` keys in `frontend/.env`).

### 3. Install & Run
```powershell
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt

# Frontend production build
cd ..\frontend
npm ci
npm run build

# Run single-process production app (serves API + built SPA on http://127.0.0.1:8000)
cd ..\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

---

## 7. Demonstration Guide

1. Open `/` to view the public landing page and click **Explore live demo** (`/demo`).
2. Adjust the **Promotional discount** and **Minimum margin floor** sliders and **Planned ad spend** to watch live Python integer-paise unit profit and exact break-even sales recalculate (and observe unsafe loss-making discounts getting blocked).
3. Click **Open** on the generated QR card (or visit `/p/demo-monsoon-cold-coffee`) to test the mobile-first promotional page and tap **I'm interested** to verify first-party event separation.
4. Test **English / Hindi / Marathi** promotional copy generation and toggle **View data table** under the Recharts graph.
5. Click **Create workspace** (`/register`) to create an isolated RLS-protected merchant account.

---

## 8. Verified Quality, Security, Accessibility & Performance Results

All results below were executed directly on branch `competition-hardening` (2026-12-07):

| Category | Executed Command | Verified Result |
|---|---|---|
| **Backend Lint & Strict Typing** | `ruff check app tests scripts` & `mypy --config-file pyproject.toml app` | **0 errors** (60 files) |
| **Backend SAST & Dependencies** | `bandit -r app -q` & `pip_audit -r requirements.txt` | **0 Bandit issues** (0 High/Med/Low), **0 CVEs** |
| **Frontend Lint, Types & Audit** | `npm run typecheck`, `npm run lint`, `npm audit` | **0 errors**, **0 npm vulnerabilities** |
| **Backend Unit & API Coverage** | `pytest --cov=app --cov-report=term-missing -q` | **32 passed, 2 skipped**, **81% total coverage** (98% analytics, 90–94% finance) |
| **Live Google Gemini Integration** | `MARKETMATE_LIVE_AI_TEST=1 pytest tests/test_live_integration.py -k test_live_gemini -v` | **1 passed** (35.82s, zero mocks: 5-day plan + Hindi copy + AI recommendations) |
| **Frontend Unit Tests** | `npm run test` (Vitest 5.1.2) | **4 passed** (2.35s) |
| **Playwright E2E + axe-core WCAG 2.1 AA** | `npx playwright test` | **3 passed** (12.8s), **0 serious/critical WCAG 2.1 AA violations** across all 12 screens |
| **Lighthouse (`/`)** | `npx lighthouse http://127.0.0.1:8012/` | **Perf 91 · A11y 100 · Best Practices 100 · SEO 100** |
| **Lighthouse (`/demo`)** | `npx lighthouse http://127.0.0.1:8012/demo` | **Perf 88 · A11y 100 · Best Practices 100 · SEO 100** |
| **Lighthouse (`/p/demo-monsoon-cold-coffee`)** | `npx lighthouse http://127.0.0.1:8012/p/demo-monsoon-cold-coffee` | **Perf 89 · A11y 100 · Best Practices 100 · SEO 100** |
| **Production Bundle Entry Size** | `npm run build` | **52.13 kB** (`17.12 kB` gzip) — down 95% from 1,090.36 kB |
| **Analytics & Finance Benchmark** | `benchmark_suite.py --live-ai` | 10k rows analytics **15.62 ms**; offer math **41.4 µs**; break-even **11.0 µs**; Gemini cache hit **0.126 ms** |

---

## 9. Detailed Audit Reports

- [Requirements Traceability Matrix](REQUIREMENTS.md)
- [Security Audit Report](docs/reports/SECURITY_AUDIT.md)
- [Performance & Efficiency Report](docs/reports/PERFORMANCE_REPORT.md)
- [Accessibility Report (WCAG 2.1 AA)](docs/reports/ACCESSIBILITY_REPORT.md)
- [Test Coverage Report](docs/reports/TEST_COVERAGE_REPORT.md)
- [Live Integration Verification Report](docs/reports/LIVE_VERIFICATION_REPORT.md)
- [AI Engineering Decisions Log](docs/reports/AI_ENGINEERING_DECISIONS.md)

---

## 10. Known Limitations & Proposed Commercial Model

- **Live Supabase migrations**: Migrations `0001`–`0004` are verified against our RLS-enforcing test harness and static SQL review, but have not yet been executed against live PostgreSQL `kqfcinsdtruxbtnyepwf` because DDL credentials are operator-only.
- **In-memory rate limiting & caching**: Because expenditure is strictly ₹0 (no Redis), rate limits and tenant-isolated AI cache entries are per-process.
- **Public hosting URL**: Not yet deployed to a public cloud host from this local workspace; single-process deployment is ready for Render/Railway/Fly/Vercel.
- **Proposed revenue model**: The ₹0 Starter / ₹499/month Growth freemium model described in the Product Brief is a **proposal**; no billing is enabled and current operating cost is **₹0**.
