# MarketMate AI — Performance & Efficiency Report

**Date**: 2026-12-07
**Branch**: `competition-hardening`
**Test Environment**: Windows local machine, Python 3.14.6, Node.js 22, FastAPI + Uvicorn serving Vite 6.4.6 production build with `GZipMiddleware`.

---

## 1. Key Performance Optimizations Implemented

1. **Pooled HTTP Clients**: Both Supabase PostgREST (`SupabaseDataClient`) and Google Gemini (`app.state.ai_http_client`) reuse lifespan-managed `httpx.AsyncClient` pools with bounded connection limits and timeouts.
2. **Tenant-Isolated AI Response Caching**: `TenantScopedAICache` (bounded LRU + TTL, keyed by `(user_id, business_id, model, task, sha256(payload))`) eliminates redundant Gemini calls without risking cross-user leakage.
3. **Gemini 3.x Low-Latency Config**: Added `thinkingConfig: {"thinkingLevel": "minimal"}` for Gemini 3.x models, eliminating >25s campaign-plan timeouts.
4. **Database Indexes & Bounded Pagination**: Added composite indexes (`idx_campaign_links_business_campaign`, `idx_campaign_events_business_campaign_time`, `idx_campaign_redemptions_business_campaign`, `idx_performance_records_campaign_source_date`) in `0004_live_marketing_tracking.sql`, alongside stable-ordered bounded PostgREST pagination (`request_all_as_user`).
5. **Frontend Route Code Splitting & GZip Compression**: Lazy-loaded all 13 routes via `React.lazy`, configured Vite `manualChunks` (`vendor-react`, `vendor-recharts`, `vendor-supabase`, `vendor-icons`, `vendor-qrcode`), removed blocking auth-spinner delay on the public landing page, and added FastAPI `GZipMiddleware(minimum_size=500)`.

---

## 2. Frontend Bundle Size (Before vs After Code Splitting)

| Metric | Before Hardening | After Hardening | Change |
|---|---|---|---|
| Main entry JS chunk (`index.js`) | **1,090.36 kB** (`299.47 kB` gzip) | **52.13 kB** (`17.12 kB` gzip) | **-95.2%** entry size |
| Vite `>500 kB` chunk warning | Present | **Eliminated (0 warnings)** | Resolved |
| `LandingPage` chunk | Bundled in 1.09 MB entry | **10.93 kB** (`3.41 kB` gzip) | Lazy-loaded |
| `PublicPromoPage` chunk | N/A | **7.25 kB** (`2.70 kB` gzip) | Lazy-loaded |
| `vendor-recharts` chunk | Bundled in 1.09 MB entry | **407.43 kB** (`111.22 kB` gzip) | Loaded only on chart pages |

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

## 4. Measured Lighthouse Scores (Production FastAPI + Vite Build)

Audited via `npx lighthouse` against `http://127.0.0.1:8012` (headless Chrome, default mobile throttling):

| Route | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
|---|---|---|---|---|---|---|---|---|---|
| **Landing (`/`)** | **91** *(up from 76)* | **100** | **100** | **100** *(up from 91)* | 0.8 s | 3.4 s *(down from 7.2 s)* | 100 ms | 0 | 1.0 s |
| **Interactive Demo (`/demo`)** | **88** *(up from 70)* | **100** | **100** | **100** *(up from 92)* | 0.8 s | 3.4 s *(down from 7.1 s)* | 210 ms | 0 | 1.7 s |
| **Public QR Promo (`/p/demo-monsoon-cold-coffee`)** | **89** *(up from 76)* | **100** | **100** | **100** *(up from 91)* | 0.8 s | 3.6 s *(down from 7.4 s)* | 110 ms | 0 | 1.1 s |

*Limitation*: Lighthouse ran locally against `127.0.0.1` with simulated mobile throttling rather than a public CDN edge; live production hosting latency will depend on the chosen free-tier hosting region.
