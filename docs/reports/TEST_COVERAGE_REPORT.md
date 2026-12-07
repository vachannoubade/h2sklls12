# MarketMate AI — Test Coverage & Verification Report

**Date**: 2026-12-08
**Release Branch**: `main` (fast-forwarded from `competition-hardening`)

---

## 1. Test Suite Separation (Honest Classification)

MarketMate AI explicitly separates deterministic unit/property/contract tests from genuine live cloud integration tests:

| Suite | Type | Command | Executed Result |
|---|---|---|---|
| **Backend Unit, Property & API Suite** | Deterministic math, **Hypothesis property-based financial invariants (200 cases/property)**, adversarial security/concurrency tests, and ASGI HTTP with in-memory RLS simulator (`test_auth.py`, `test_businesses_products.py`, `test_domain_money.py`, `test_full_closed_loop.py`, `test_health.py`, `test_supabase_client.py`, `test_security_and_hardening.py`, `test_tracking_and_economics.py`, `test_invariants_and_coverage.py`) | `python -m pytest tests/ --cov=app --cov-branch --cov-report=term-missing -q` | **70 passed, 2 skipped** (opt-in live tests) in 8.46s |
| **Live Supabase 2-Account RLS + Full Workflow Test** | **Live Cloud DB + Live Auth + Live Gemini (ZERO mocks)** — real Supabase Auth sign-in for Account A & Account B, live PostgreSQL RLS, atomic `save_campaign_bundle`, profit-safe offer save + unsafe 422 rejection, first-party tracking link, public promo redaction, deduped visit/CTA vs confirmed redemption, analytics & recommendations persistence, Account B cross-user denial, and automatic cleanup | `$env:MARKETMATE_LIVE_TEST="1"; $env:MARKETMATE_REQUIRE_LIVE_AI="1"; pytest tests/test_live_integration.py -v` | **1 passed, 2 deselected in 40.72s** (verified live on checkpoint `c3a07db`; Account B is now strictly mandatory when `MARKETMATE_LIVE_TEST=1`) |
| **Live Google Gemini Integration Test** | **Live API (ZERO mocks)** — real `gemini-3.5-flash-lite` structured 5-day campaign plan, live Hindi Instagram copy, live evidence-based performance recommendations | `$env:MARKETMATE_LIVE_AI_TEST="1"; pytest tests/test_live_integration.py -k test_live_gemini -v` | **1 passed in 35.82s** |
| **Frontend Unit & Component Tests (Vitest 5.1.2 + v8 coverage)** | `App.test.tsx` + `unit.test.tsx` (integer paise parsing/formatting, `AccessibleChartTable` WCAG toggle, `apiRequest` bearer & error handling, `PublicPromoPage` visit/CTA/404, `PublicDemoPage` sample banner + `success_metric` + content preview, protected workspace redirect, authenticated catalog) | `npx vitest run --coverage` | **11 passed (2 files)** in 3.77s |
| **Playwright Live Public & WCAG 2.1 AA Suite** | **Real local FastAPI + production Vite build (ZERO intercepted API routes)** — Landing, Interactive Demo, Public Promo QR page, Login, Register + **Desktop (1280×860), Tablet (768×1024), Mobile (390×844)** overflow + **keyboard-only `Tab` → `Skip to main content` check** + `@axe-core/playwright` | `npx playwright test tests/e2e/public-and-a11y.spec.ts` | **1 passed** — **0 serious/critical WCAG 2.1 AA violations** |
| **Playwright Mocked Workspace UI & WCAG 2.1 AA Suite** | Fixture-based UI state test (explicitly labelled mocked API responses; NOT proof of live DB/RLS) + `@axe-core/playwright` across all 7 workspace pages | `npx playwright test tests/e2e/ui-mocked.spec.ts` | **2 passed** — **0 serious/critical WCAG 2.1 AA violations** |

---

## 2. Backend Code Coverage (`pytest --cov=app --cov-branch`)

Measured on Python 3.14.6 (`coverage 7.18.0`) across `3,158` executable statements and `746` branches:

- **Backend Line (Statement) Coverage**: **87.43%** (`2,761 / 3,158` statements)
- **Backend Branch Coverage**: **65.42%** (`488 / 746` branches)
- **Backend Combined Line + Branch Coverage**: **83.22%**

### Critical Business Logic, AI & Security Module Coverage (Combined Line + Branch)

| Module | Statements | Branches | Combined Cover | Role |
|---|---|---|---|---|
| `app/domain/campaign_economics.py` | 61 | 14 | **100%** | Contribution profit & exact break-even sales |
| `app/analytics/contracts.py` | 14 | 4 | **100%** | Safe zero-denominator math |
| `app/ai/cache.py` | 55 | 10 | **100%** | Tenant-isolated TTL/LRU AI cache |
| `app/ai/provider.py` | 25 | 4 | **100%** | Honest AI readiness reporting |
| `app/ai/dependencies.py` | 13 | 2 | **100%** | Pooled HTTP client & cache DI |
| `app/domain/money.py` | 36 | 12 | **98%** | Integer paise & INR formatting |
| `app/middleware/error_handlers.py` | 44 | 0 | **98%** | Error envelope & `X-Request-ID` sanitization |
| `app/analytics/engine.py` | 122 | 32 | **97%** | KPI aggregation, CTR coverage, recommendations + `success_metric` |
| `app/api/public.py` | 88 | 6 | **94%** | Public promo page, event ingestion, isolated demo |
| `app/domain/offers.py` | 115 | 54 | **93%** | Margin-protected discount bounds & blocking |
| `app/middleware/security.py` | 121 | 38 | **92%** | Security headers, XFF-hardened rate limiting, payload limits |
| `app/api/tracking.py` | 39 | 0 | **92%** | Tracking links, redemptions, funnel endpoints |
| `app/auth/verifier.py` | 82 | 24 | **82%** | Cryptographic JWT verification |
| `app/ai/generator.py` | 425 | 170 | **75%** | Gemini JSON parsing, retries, sanitization, EN/HI/MR fallbacks |

---

## 3. Frontend Unit Coverage (`vitest run --coverage`, v8 provider)

- **Overall Frontend Unit Coverage**: **25.89% lines** (`25.19%` statements, `19.31%` branches, `21.27%` functions) across all `frontend/src` files.
- **High-Coverage Core Modules**: `apiClient.ts` (**100%**), `AccessibleChartTable.tsx` (**100%**), `BrandMark.tsx` (**100%**), `Button.tsx` (**100%**), `Input.tsx` (**100%**), `StatusBadge.tsx` (**100%**), `navigation.ts` (**100%**), `utils.ts` (**95%**), `PublicPromoPage.tsx` (**69.23%**), `PublicDemoPage.tsx` (**67.18%**).
- **Honest Gap**: Large authenticated workspace page components (`AnalyticsPage.tsx`, `CampaignsPage.tsx`, `SmartOffersPage.tsx`, `OverviewPage.tsx`) are covered end-to-end by Playwright (`tests/e2e/ui-mocked.spec.ts`) rather than jsdom unit tests, which keeps raw Vitest line coverage at 25.89%.

---

## 4. Continuous Integration (`.github/workflows/ci.yml`)

GitHub Actions CI enforces on every push and pull request:
- **Backend**: `ruff check`, `mypy --config-file pyproject.toml app`, `bandit -r app -ll`, `pip-audit -r requirements.txt`, and `pytest --cov=app --cov-fail-under=75`.
- **Frontend**: `npm audit --audit-level=high`, `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build`.
- No test credentials or secrets are committed or required by default CI.
