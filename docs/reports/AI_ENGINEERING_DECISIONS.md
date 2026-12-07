# MarketMate AI — AI-Assisted Engineering Decisions Log

**Date**: 2026-12-07
**Branch**: `competition-hardening`

This document records genuine engineering decisions made during competition hardening, why each choice was made, and how each change was verified empirically.

---

## 1. Live Gemini Model Selection & Thinking-Latency Fix
- **Observation**: Probing the configured API key against `generativelanguage.googleapis.com/v1beta/models` revealed that `gemini-2.5-flash` and `gemini-2.5-flash-lite` now return `HTTP 404` for new keys with Google directing callers to `models/gemini-3.5-flash-lite`. However, initial campaign bundle requests to `gemini-3.5-flash-lite` exceeded the 20s deadline due to default internal thinking tokens.
- **Decision**: Kept `gemini-3.5-flash-lite` as the default free-tier model, added `thinkingConfig: {"thinkingLevel": "minimal"}` for Gemini 3.x models, injected a lifespan-pooled `httpx.AsyncClient` to reuse TLS connections, and introduced a bounded tenant-isolated TTL/LRU cache (`TenantScopedAICache`).
- **Verification**: `test_live_gemini_campaign_content_and_recommendations` passed end-to-end against live Google Gemini (5-day campaign bundle + Hindi caption + evidence-based performance recommendations), and `benchmark_suite.py --live-ai` measured cache-hit latency at `0.126 ms` vs `11,676.53 ms` cache miss.

## 2. Privacy-Safe First-Party Tracking Without Disabling RLS
- **Problem**: Public customers scanning a shop's QR poster are unauthenticated (`anon`), yet business tables must remain strictly protected by PostgreSQL Row Level Security with zero `anon` table grants and zero `service_role` keys.
- **Decision**: Added migration `0004_live_marketing_tracking.sql` with three RLS-protected tables (`campaign_links`, `campaign_events`, `campaign_redemptions`) and exposed ONLY two narrowly scoped `SECURITY DEFINER` RPCs (`get_public_promo_page`, `record_public_campaign_event`) with `SET search_path = pg_catalog, pg_temp`. Private fields (`variable_cost_paise`, `owner_id`, budgets) are never returned; raw IPs and customer PII are never stored (deduplication uses a salted hourly SHA-256 hash); and CTA clicks are strictly separated from owner-confirmed redemptions.
- **Verification**: Covered by `backend/tests/test_tracking_and_economics.py` (XSS URL rejection, private field exclusion, hourly dedupe, bot filtering, CTA-vs-redemption separation, and cross-user 404 isolation).

## 3. Eliminating XSS Surface & Dependency CVEs
- **Decision**: Upgraded `vitest` from `3.1.1` to `5.1.2` to resolve 2 critical `tinypool` RCE advisories and 1 moderate `@vitest/mocker` advisory (`npm audit` → 0 vulnerabilities). Implemented QR rendering with `QRCode.toDataURL` into an `<img>` element instead of `dangerouslySetInnerHTML`. Added `SecurityHeadersMiddleware`, `PayloadSizeLimitMiddleware`, and `RateLimitMiddleware` in FastAPI, and replaced all production `assert` statements with explicit runtime guards (`bandit` → 0 issues).

## 4. Bundle Code Splitting & WCAG 2.1 AA Compliance
- **Decision**: Replaced eager route imports in `App.tsx` with `React.lazy` + `<Suspense>` and configured Vite `manualChunks` (`vendor-react`, `vendor-recharts`, `vendor-supabase`, `vendor-icons`, `vendor-qrcode`), cutting the main entry JS chunk from `1,090.36 kB` down to `52.14 kB` (`17.12 kB` gzip) and deferring the `407.43 kB` Recharts chunk to analytics/demo views only.
- **Accessibility Catch**: Running `@axe-core/playwright` across all 12 screens caught a critical WCAG 4.1.2 `button-name` violation on an icon-only schedule toggle button in `CampaignsPage.tsx` and a missing `<main>` landmark on `RegisterPage.tsx`. Both were fixed and re-verified with 0 serious/critical axe-core violations across all pages.
