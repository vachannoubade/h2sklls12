# MarketMate AI — Performance & Efficiency Report

**Date**: 2026-12-08
**Release Branch**: `main` (fast-forwarded from `competition-hardening`)
**Test Environment**: Windows local machine, Python 3.14.6, Node.js 22, FastAPI + Uvicorn serving Vite 6.4.6 production build with `GZipMiddleware` and immutable `/assets/*` caching.

---

## 1. Key Performance Optimizations Implemented

1. **Zero-Leak Public Entry Shell (`AuthenticatedApp.tsx` + Vite `manualChunks`)**:
   - Isolated `AuthProvider`, `BusinessProvider`, `AppShell`, and `@supabase/supabase-js` inside a lazy-loaded `AuthenticatedApp` boundary so public routes (`/`, `/demo`, `/p/:slug`) never download `vendor-supabase` (`232.04 kB`) or `vendor-recharts` (`407.07 kB`).
   - Moved shared UI utilities (`clsx`, `tailwind-merge`, `class-variance-authority`) into `vendor-react` to eliminate Rollup chunk leaks from `vendor-recharts`.
   - Split Recharts out of `PublicDemoPage` via lazy-loaded `DemoAnalyticsChart.tsx` with a fixed-height `h-60` Suspense container (`CLS = 0.000`).
2. **Zero-CLS Locally Bundled Typography (`globals.css`)**:
   - Served only `inter-latin-wght-normal.woff2` (`48.26 kB`, removing `85 kB` unused `latin-ext` subset) with `font-display: optional` and metric-matched `Inter Fallback` (`size-adjust: 107%`, `ascent-override: 90%`, `descent-override: 22%`), eliminating web-font CLS (`0.301` → **`0.000`**).
3. **Immutable Asset Caching & GZip Compression (`backend/app/main.py`)**:
   - Added `Cache-Control: public, max-age=31536000, immutable` on hashed Vite `/assets/*` responses alongside `GZipMiddleware(minimum_size=500)`.
4. **Pooled HTTP Clients & Tenant-Isolated AI Caching**:
   - Both Supabase PostgREST (`SupabaseDataClient`) and Google Gemini (`app.state.ai_http_client`) reuse lifespan-managed `httpx.AsyncClient` pools.
   - `TenantScopedAICache` (bounded LRU + TTL keyed by `(user_id, business_id, model, task, sha256(payload))`) serves repeat calls in `0.126 ms` without cross-user leakage.
   - Added `thinkingConfig: {"thinkingLevel": "minimal"}` for Gemini 3.x models.
5. **Database Indexes & Bounded Pagination**:
   - Added composite indexes (`idx_campaign_links_business_campaign`, `idx_campaign_events_business_campaign_time`, `idx_campaign_redemptions_business_campaign`, `idx_performance_records_campaign_source_date`) in `0004_live_marketing_tracking.sql`, alongside stable-ordered bounded PostgREST pagination (`request_all_as_user`).

---

## 2. Frontend Bundle Size Progression (Before vs Final Release)

| Metric | Original Baseline | Initial Split (`0be89e5`) | Final Release | Total Change |
|---|---|---|---|---|
| Main entry JS chunk (`index.js`) | **1,090.36 kB** (`299.47 kB` gz) | `52.13 kB` (`17.12 kB` gz) | **16.78 kB** (`5.89 kB` gz) | **-98.5%** entry size |
| `dist/index.html` preloaded vendor chunks | All code in 1 bundle | `vendor-react`, `vendor-recharts`, `vendor-supabase` | **`vendor-react` + `vendor-icons` ONLY** | **-639 kB** removed from landing preload |
| Vite `>500 kB` chunk warning | Present | Eliminated | **Eliminated (0 warnings)** | Resolved |
| `vendor-recharts` chunk | Bundled in entry | `407.43 kB` (`111.22 kB` gz) | **407.07 kB** (`111.08 kB` gz, lazy only) | Deferred off initial render |
| `vendor-supabase` chunk | Bundled in entry | `232.04 kB` (`60.58 kB` gz) | **232.04 kB** (`60.58 kB` gz, auth routes only) | Deferred off public pages |
| Local Inter woff2 font weight | `133 kB` (latin + latin-ext) | `133 kB` | **48.26 kB** (latin subset only) | **-63.7%** font bytes |

---

## 3. Measured Backend & AI Latencies (`backend/scripts/benchmark_suite.py --live-ai`)

| Workload | Test Conditions | Measured Result |
|---|---|---|
| **Offer Profit Evaluation** (`evaluate_product_offer`) | 10,000 iterations (warm-up excluded) | **413.82 ms total** (**41.38 µs / call**) |
| **Campaign Contribution & Break-Even** (`calculate_campaign_contribution_economics`) | 10,000 iterations (warm-up excluded) | **110.02 ms total** (**11.00 µs / call**) |
| **Python Analytics Engine** (`compute_analytics_bundle`) | 10,000 performance rows, 5 runs | **Median 15.62 ms** (min 15.30 ms, max 16.86 ms) |
| **`GET /api/health`** (FastAPI ASGI) | 25 runs, unconfigured offline probe | **Median 2.99 ms**, p95 **3.49 ms** |
| **`GET /api/public/demo/workspace`** (FastAPI ASGI) | 25 runs, full 14-row analytics + offer + economics | **Median 1.85 ms**, p95 **2.16 ms** |
| **`POST /api/public/demo/simulate-offer`** (FastAPI ASGI) | 25 runs | **Median 2.33 ms**, p95 **2.76 ms** |
| **`POST /api/public/demo/campaign-economics`** (FastAPI ASGI) | 25 runs | **Median 2.26 ms**, p95 **2.91 ms** |
| **Live Gemini Content Generation** (`gemini-3.5-flash-lite`) | Cache miss (live HTTPS to Google API) | **11,676.53 ms** (`ai_generated`) |
| **Tenant-Isolated AI Cache Hit** | Same user/business/payload repeat call | **0.126 ms** (`ai_generated · cached`) |

---

## 4. Measured Lighthouse Scores (3 Comparable Sequential Runs — Exact Medians)

Audited via `npx lighthouse` against local production Uvicorn (`http://127.0.0.1:8016`, headless Chrome, default mobile throttling). All 3 completed runs per route are reported below with exact medians (no cherry-picking):

| Route | Performance (3 Runs) | **Median Perf** | **A11y** | **Best Practices** | **SEO** | **Median FCP** | **Median LCP** | **Median TBT** | **Median CLS** | **Median SI** |
|---|---|---|---|---|---|---|---|---|---|---|
| **Landing (`/`)** | `100, 100, 100` | **100** *(up from 76)* | **100** | **100** | **100** | **783 ms** | **783 ms** *(down from 7.2 s)* | **45 ms** | **0.000** | **783 ms** |
| **Public QR Promo (`/p/demo-monsoon-cold-coffee`)** | `97, 98, 98` | **98** *(up from 76)* | **100** | **100** | **100** | **780 ms** | **2,259 ms** *(down from 7.4 s)* | **102 ms** | **0.000** | **955 ms** |
| **Interactive Demo (`/demo`)** | `95, 87, 96` | **95** *(up from 70)* | **100** | **100** | **100** | **801 ms** | **2,611 ms** *(down from 7.1 s)* | **149 ms** | **0.000** | **1,163 ms** |

*Limitation*: Lighthouse ran locally against `127.0.0.1` with simulated mobile 4G throttling rather than a public CDN edge; live production latency will also include the hosting region's network RTT and free-tier cold start when waking from idle.
