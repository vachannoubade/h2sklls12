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

## 2. Deployment & Live Cloud Verification Status

- **Repository**: https://github.com/vachannoubade/h2sklls12 (`main` branch, CI verified green)
- **Live Supabase Cloud Database & RLS**: **VERIFIED LIVE** on `kqfcinsdtruxbtnyepwf.supabase.co` — migrations `0001`–`0004` applied, all **13/13 tables** present with RLS enabled, direct `anon` reads rejected with `HTTP 401`, and the **two-account live end-to-end workflow + cross-user RLS isolation test passed (`1 passed, 2 deselected in 40.72s`, zero mocks)**. See [LIVE_VERIFICATION_REPORT.md](docs/reports/LIVE_VERIFICATION_REPORT.md).
- **Live Google Gemini Integration**: **VERIFIED LIVE** (`gemini-3.5-flash-lite`, zero mocks — 5-day campaign plan, Hindi caption, and evidence-based recommendations with measurable `success_metric`).
- **Public Cloud Deployment**: Ready for 1-click free-tier single-origin deployment via [`render.yaml`](render.yaml) / [`Procfile`](Procfile) (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). No cloud hosting credential token is authenticated in this local environment, so a live public HTTPS URL awaits operator sign-in/deploy on Render Free tier (**₹0 expenditure**).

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
7. **Python Analytics & Evidence-Based Recommendations (`/analytics`, `/overview`)**: Zero-denominator-safe KPIs, Recharts charts with WCAG-accessible data tables, default exclusion of labelled `demo` rows, and deterministic + live Gemini evidence-based improvement recommendations—each carrying a measurable **`success_metric`**.
8. **Public Landing & Safe Isolated Demo (`/`, `/demo`)**: Evaluators can explore live Python calculators, QR promo links, multilingual copy previews (rate-limited), and sample analytics without accessing any private user workspace.

---

## 5. Architecture & Locked Tech Stack

- **Frontend**: React 19, TypeScript (strict), Vite 6, Tailwind CSS 4, Lucide icons, Recharts, React Router 7, `@supabase/supabase-js`, `@fontsource-variable/inter` (locally bundled latin woff2, zero external font CDNs), `qrcode`.
- **Backend**: Single Python FastAPI application (`backend/app`), Uvicorn, Pydantic v2, pooled `httpx.AsyncClient`, `PyJWT[crypto]`, `GZipMiddleware`, immutable `/assets/*` cache headers, XFF-hardened sliding-window rate limiter, payload size limits, and defensive HTTP security headers.
- **Database**: Supabase PostgreSQL with Row Level Security enabled on all 13 tables (`supabase/migrations/0001`–`0004`), forwarding each authenticated user's Bearer JWT on every CRUD operation (never `service_role`).
- **AI**: Google Gemini (`gemini-3.5-flash-lite` free tier) with `thinkingLevel: "minimal"`, bounded deadlines, prompt-injection sanitization, Pydantic validation, tenant-isolated TTL/LRU cache, and deterministic English/Hindi/Marathi fallback.

---

## 6. Installation & Local Setup

### Prerequisites
- Python 3.12+ (tested on Python 3.14.6)
- Node.js 20+ / npm 10+
- A free-tier Supabase project and (optional) free-tier Google AI Studio Gemini API key

### 1. Apply Supabase SQL Migrations
Open the Supabase SQL Editor for your project and execute **`supabase/apply_all_migrations.sql`** (migrations `0001`–`0004` in order).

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

For zero-cost public cloud deployment on Render Free tier, follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## 7. Demonstration Guide

1. Open `/` to view the public landing page and click **Explore live demo** (`/demo`).
2. Adjust the **Promotional discount** and **Minimum margin floor** sliders and **Planned ad spend** to watch live Python integer-paise unit profit and exact break-even sales recalculate (and observe unsafe loss-making discounts getting blocked).
3. Click **Open** on the generated QR card (or visit `/p/demo-monsoon-cold-coffee`) to test the mobile-first promotional page and tap **I'm interested** to verify first-party event separation.
4. Test **English / Hindi / Marathi** promotional copy generation and toggle **View data table** under the Recharts graph.
5. Click **Create workspace** (`/register`) to create an isolated RLS-protected merchant account.

---

## 8. Verified Quality, Security, Accessibility & Performance Results

All results below were directly executed and measured (2026-12-08):

| Category | Executed Command | Verified Result |
|---|---|---|
| **Backend Lint & Strict Typing** | `ruff check app tests scripts` & `mypy --config-file pyproject.toml app` | **0 errors** (60 source files) |
| **Backend SAST & Dependencies** | `bandit -r app -q` & `pip_audit --local` | **0 Bandit issues** (0 High/Med/Low), **0 CVEs** |
| **Frontend Lint, Types & Audit** | `npm run typecheck`, `npm run lint`, `npm audit` | **0 errors**, **0 npm vulnerabilities** |
| **Backend Unit, Property & API Coverage** | `pytest tests/ --cov=app --cov-branch -q` | **70 passed, 2 skipped**, **87.43% line / 65.42% branch / 83.22% combined** (Hypothesis 200-case invariants) |
| **Live Supabase 2-Account RLS + Workflow** | `MARKETMATE_LIVE_TEST=1 pytest tests/test_live_integration.py -v` | **1 passed, 2 deselected in 40.72s** (zero mocks: Account A full flow + Account B RLS isolation + cleanup) |
| **Live Google Gemini Integration** | `MARKETMATE_LIVE_AI_TEST=1 pytest tests/test_live_integration.py -k test_live_gemini -v` | **1 passed** (35.82s, zero mocks: 5-day plan + Hindi copy + AI recommendations) |
| **Frontend Unit Tests & Coverage** | `npx vitest run --coverage` (Vitest 5.1.2) | **11 passed (2 files)** in 3.77s (**25.89%** overall lines; 100% `apiClient` & UI primitives; 95% `utils`) |
| **Playwright E2E + axe-core WCAG 2.1 AA** | `npx playwright test` | **3 passed** (18.0s), **0 serious/critical WCAG 2.1 AA violations** across Desktop, Tablet, Mobile & keyboard `Tab` |
| **Lighthouse (`/`) — 3-Run Median** | `npx lighthouse http://127.0.0.1:8016/` | **Perf 100 (`100,100,100`) · A11y 100 · BP 100 · SEO 100 · LCP 783 ms · CLS 0.000** |
| **Lighthouse (`/p/demo-monsoon-cold-coffee`) — 3-Run Median** | `npx lighthouse .../p/demo-monsoon-cold-coffee` | **Perf 98 (`97,98,98`) · A11y 100 · BP 100 · SEO 100 · LCP 2.26 s · CLS 0.000** |
| **Lighthouse (`/demo`) — 3-Run Median** | `npx lighthouse http://127.0.0.1:8016/demo` | **Perf 95 (`95,87,96`) · A11y 100 · BP 100 · SEO 100 · LCP 2.61 s · CLS 0.000** |
| **Production Bundle Entry Size** | `npm run build` | **`16.78 kB`** (`5.89 kB` gzip) — **-98.5%** vs original `1,090.36 kB` (0 Recharts/Supabase on landing) |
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
- [Zero-Cost Cloud Deployment Guide](docs/DEPLOYMENT.md)

---

## 10. Known Limitations & Proposed Commercial Model

- **In-memory rate limiting & caching**: Because expenditure is strictly ₹0 (no Redis), rate limits and tenant-isolated AI cache entries are per-process (consistent under single-worker deployments such as Render Free tier).
- **Public hosting URL**: Configured for 1-click free-tier deployment via [`render.yaml`](render.yaml), awaiting operator account sign-in/deploy.
- **Automated vs human accessibility**: Automated `@axe-core/playwright`, keyboard focus, and Lighthouse 100/100 audits do not replace manual NVDA/VoiceOver screen-reader testing.
- **Proposed revenue model**: The ₹0 Starter / ₹499/month Growth freemium model described in the Product Brief is a **proposal**; no billing is enabled and current operating cost is **₹0**.
