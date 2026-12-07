# MarketMate AI — Project State

**Current stage**: Final Competition Release (`main` fast-forwarded from `competition-hardening`)
**Status**: **LIVE SUPABASE SCHEMA (`0004`, 13/13 RLS TABLES), LIVE 2-ACCOUNT RLS WORKFLOW, LIVE GEMINI, SECURITY SCANS & LIGHTHOUSE 100/100/100/100 LANDING VERIFIED**
**Last updated**: 2026-12-08

## Live Cloud Verification Snapshot

| Check | Status | Evidence |
|---|---|---|
| **Supabase Migrations `0001`–`0004`** | **VERIFIED LIVE** | `marketmate_schema_status()` returned `HTTP 200`, `schema_version: "0004"`, all **13/13 tables** `present: true` and `rls_enabled: true` |
| **Supabase `anon` Table Lockdown** | **VERIFIED LIVE** | Direct REST reads to `businesses`, `campaign_links`, `campaign_events`, `campaign_redemptions` returned `HTTP 401 (42501 permission denied)` |
| **Supabase Public Tracking RPCs** | **VERIFIED LIVE** | `get_public_promo_page` returned `200 null` on unknown slug; `record_public_campaign_event` rejected invalid `'sale'` event type with `HTTP 400 (22023)` |
| **Two-Account Live RLS + Full Workflow** | **VERIFIED LIVE (ZERO MOCKS)** | Operator executed `MARKETMATE_LIVE_TEST=1` + `MARKETMATE_REQUIRE_LIVE_AI=1` on `c3a07db`: **`1 passed, 2 deselected in 40.72s`** (Account A full workflow + Account B cross-user RLS denial + automatic cleanup); Account B is now strictly mandatory in `test_live_integration.py` |
| **Google Gemini (`gemini-3.5-flash-lite`)** | **VERIFIED LIVE (ZERO MOCKS)** | `MARKETMATE_LIVE_AI_TEST=1` passed in 35.82s (5-day campaign plan + Hindi caption + evidence-based recommendations with `success_metric`) |
| **Single-Origin Cloud Deployment** | **CONFIGURED (`render.yaml`, `Procfile`, `docs/DEPLOYMENT.md`)** | Zero-cost Render Free Blueprint + dynamic `window.location.origin` Supabase Auth redirects ready; public HTTPS deploy awaits operator Render account sign-in (no cloud credentials stored locally; ₹0 cost policy) |

## Final Automated Quality, Security, Coverage & Performance Snapshot

- **Backend**:
  - `ruff check`: **0 errors**
  - `mypy --config-file backend/pyproject.toml backend/app`: **0 issues across 60 source files**
  - `bandit -r backend/app -q`: **0 issues** (0 High / 0 Medium / 0 Low)
  - `pip_audit --local`: **No known vulnerabilities found**
  - `pytest --cov=app --cov-branch`: **70 passed, 2 skipped** (opt-in live cloud tests) in `8.46s` — **87.43% line coverage** (`2,761 / 3,158`), **65.42% branch coverage** (`488 / 746`), **83.22% combined** (Hypothesis property-based financial invariants: 200 cases/property; 100% `campaign_economics`, 100% `ai/cache`, 98% `money`, 97% `analytics/engine`, 93% `offers`, 92% `security`)
- **Frontend**:
  - `tsc -b --noEmit`: **0 errors**
  - `eslint .`: **0 errors**
  - `npm audit`: **0 vulnerabilities**
  - `vitest run --coverage`: **11 passed (2 files)** in `3.77s` — **25.89% line coverage** (`25.19%` statements, `19.31%` branches; `100%` on `apiClient`, `AccessibleChartTable`, UI primitives; `95%` `utils`; `69%` `PublicPromoPage`; `67%` `PublicDemoPage`)
  - `vite build`: Entry JS **`16.78 kB`** (`5.89 kB` gzip, **-98.5%** vs original `1,090.36 kB`), 0 chunk warnings, zero Recharts/Supabase preload on landing
  - `playwright test`: **3 passed (18.0s)** — Desktop (`1280×860`), Tablet (`768×1024`), Mobile (`390×844`), keyboard-only `Tab` skip-link check, `@axe-core/playwright` **0 serious/critical WCAG 2.1 AA violations** across all 12 screens
- **Lighthouse (3 Comparable Sequential Runs — Exact Medians, Local Production Uvicorn)**:
  - **Landing (`/`)**: Performance **100** (`100, 100, 100`), Accessibility **100**, Best Practices **100**, SEO **100**, LCP **783 ms**, TBT **45 ms**, CLS **0.000**
  - **Public QR Promo (`/p/demo-monsoon-cold-coffee`)**: Performance **98** (`97, 98, 98`), Accessibility **100**, Best Practices **100**, SEO **100**, LCP **2,259 ms**, TBT **102 ms**, CLS **0.000**
  - **Interactive Demo (`/demo`)**: Performance **95** (`95, 87, 96`), Accessibility **100**, Best Practices **100**, SEO **100**, LCP **2,611 ms**, TBT **149 ms**, CLS **0.000**
