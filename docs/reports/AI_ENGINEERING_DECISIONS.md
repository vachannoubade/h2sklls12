# MarketMate AI — AI-Assisted Engineering Decisions Log

**Date**: 2026-12-08
**Release Branch**: `main` (fast-forwarded from `competition-hardening`)

This document records genuine engineering decisions made during competition hardening, why each choice was made, and how each change was verified empirically.

---

## 1. Live Gemini Model Selection, Thinking-Latency Fix & Actionable Recommendations
- **Observation**: Probing the configured API key against `generativelanguage.googleapis.com/v1beta/models` revealed that `gemini-2.5-flash` and `gemini-2.5-flash-lite` now return `HTTP 404` for new keys with Google directing callers to `models/gemini-3.5-flash-lite`. Initial campaign bundle requests to `gemini-3.5-flash-lite` also exceeded the 20s deadline due to default internal thinking tokens.
- **Decision**: Kept `gemini-3.5-flash-lite` as the default free-tier model, added `thinkingConfig: {"thinkingLevel": "minimal"}` for Gemini 3.x models, injected a lifespan-pooled `httpx.AsyncClient` to reuse TLS connections, introduced a bounded tenant-isolated TTL/LRU cache (`TenantScopedAICache`), and extended both deterministic and Gemini `RecommendationItem` outputs with a required measurable **`success_metric`** field so every suggestion defines a falsifiable target.
- **Verification**: `test_live_gemini_campaign_content_and_recommendations` passed end-to-end against live Google Gemini (5-day campaign bundle + Hindi caption + evidence-based performance recommendations), `test_live_integration.py` passed end-to-end across 2 live Supabase accounts + live Gemini in `40.72s`, and `benchmark_suite.py --live-ai` measured cache-hit latency at `0.126 ms` vs `11,676.53 ms` cache miss.

## 2. Privacy-Safe First-Party Tracking Without Disabling RLS
- **Problem**: Public customers scanning a shop's QR poster are unauthenticated (`anon`), yet business tables must remain strictly protected by PostgreSQL Row Level Security with zero `anon` table grants and zero `service_role` keys.
- **Decision**: Added migration `0004_live_marketing_tracking.sql` with three RLS-protected tables (`campaign_links`, `campaign_events`, `campaign_redemptions`) and exposed ONLY two narrowly scoped `SECURITY DEFINER` RPCs (`get_public_promo_page`, `record_public_campaign_event`) with `SET search_path = pg_catalog, pg_temp`. Private fields (`variable_cost_paise`, `owner_id`, budgets) are never returned; raw IPs and customer PII are never stored (deduplication uses a salted hourly SHA-256 hash); and CTA clicks are strictly separated from owner-confirmed redemptions.
- **Verification**: Verified live on `kqfcinsdtruxbtnyepwf.supabase.co` (`marketmate_schema_status()` confirmed `13/13` tables RLS-enabled, direct `anon` reads returned `401`, invalid `'sale'` event rejected with `400`), plus 10-way concurrent duplicate event deduplication and live 2-account RLS isolation tests.

## 3. Adversarial Security, Property-Based Financial Verification & Zero CVEs
- **Decision**:
  - Upgraded `vitest` (`3.1.1` → `5.1.2`) and venv `pip` (`26.1.2` → `26.3`) → **0 npm CVEs** and **0 Python CVEs**.
  - Hardened `RateLimitMiddleware._extract_client_key()` to use the rightmost `X-Forwarded-For` proxy hop + transport peer host so spoofed leftmost `X-Forwarded-For` headers cannot bypass rate limits.
  - Added Hypothesis property-based tests (200 generated inputs/property) proving integer-paise offer safety bounds and exact break-even ceiling invariants never drift or under-estimate required units.
  - Replaced all production `assert` statements with explicit runtime guards (`bandit` → 0 issues) and made Account B strictly mandatory when `MARKETMATE_LIVE_TEST=1` runs.

## 4. Zero-Leak Public Bundle Splitting, Zero-CLS Typography & WCAG 2.1 AA
- **Decision**:
  - Isolated `AuthProvider`/`BusinessProvider`/`@supabase/supabase-js` into lazy-loaded `AuthenticatedApp.tsx`, moved `clsx`/`tailwind-merge`/`class-variance-authority` into `vendor-react`, and lazy-loaded `DemoAnalyticsChart.tsx` so public routes never preload `vendor-recharts` (`407 kB`) or `vendor-supabase` (`232 kB`). Entry JS dropped from `1,090.36 kB` → `52.13 kB` → **`16.78 kB` (`5.89 kB` gzip)**.
  - Switched locally bundled Inter Variable (`48.26 kB` latin subset) to `font-display: optional` with metric-matched `Inter Fallback` overrides (`size-adjust: 107%`), eliminating the `0.301` web-font layout shift (`CLS → 0.000`).
  - Added `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.
- **Verification**: 3× sequential Lighthouse audits achieved **100/100/100/100** median on Landing (`783 ms` LCP, `0.000` CLS), **98/100/100/100** on Public QR Promo, and **95/100/100/100** on Interactive Demo; `@axe-core/playwright` passed with **0 serious/critical WCAG 2.1 AA violations** across Desktop (`1280×860`), Tablet (`768×1024`), Mobile (`390×844`), and keyboard-only `Tab` skip-link navigation.
