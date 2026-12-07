# MarketMate AI — Test Coverage & Verification Report

**Date**: 2026-12-07
**Branch**: `competition-hardening`

---

## 1. Test Suite Separation (Honest Classification)

MarketMate AI explicitly separates fixture/unit tests from genuine live integration tests:

| Suite | Type | Command | Executed Result |
|---|---|---|---|
| **Backend Unit & API Contract Suite** | Deterministic domain math + ASGI HTTP with in-memory RLS simulator (`test_auth.py`, `test_businesses_products.py`, `test_domain_money.py`, `test_full_closed_loop.py`, `test_health.py`, `test_supabase_client.py`, `test_security_and_hardening.py`, `test_tracking_and_economics.py`) | `python -m pytest --cov=app --cov-report=term-missing -q` | **32 passed, 2 skipped** (opt-in live tests) in 2.90s |
| **Live Google Gemini Integration Test** | **Live API (ZERO mocks)** — real `gemini-3.5-flash-lite` structured 5-day campaign plan, live Hindi Instagram copy, live evidence-based performance recommendations | `$env:MARKETMATE_LIVE_AI_TEST="1"; pytest tests/test_live_integration.py -k test_live_gemini -v` | **1 passed** in 35.82s |
| **Live Supabase 2-Account RLS Test** | **Live DB (ZERO mocks)** — real Supabase Auth + PostgreSQL RLS + atomic `save_campaign_bundle` + optional 2nd account denial | `$env:MARKETMATE_LIVE_TEST="1"; pytest tests/test_live_integration.py` | **Skipped** (awaiting operator SQL Editor migration run & test account credentials) |
| **Frontend Unit Tests (Vitest 5.1.2)** | Unit & RTL component tests (`App.test.tsx`: integer paise conversion, public landing, protected route redirect, authenticated catalog) | `npm run test` | **4 passed** in 3.00s |
| **Playwright Live Public & WCAG 2.1 AA Suite** | **Real local FastAPI + production Vite build (ZERO intercepted API routes)** — Landing, Interactive Demo, Public Promo QR page, Login, Register + desktop & mobile overflow + `@axe-core/playwright` | `npx playwright test tests/e2e/public-and-a11y.spec.ts` | **1 passed** (6.0s) — **0 serious/critical WCAG 2.1 AA violations** |
| **Playwright Mocked Workspace UI & WCAG 2.1 AA Suite** | Fixture-based UI state test (explicitly labelled mocked API responses; NOT proof of live DB/RLS) + `@axe-core/playwright` across all 7 workspace pages | `npx playwright test tests/e2e/ui-mocked.spec.ts` | **2 passed** (1.5s + 6.5s) — **0 serious/critical WCAG 2.1 AA violations** |

---

## 2. Backend Code Coverage (`pytest --cov=app`)

Measured on Python 3.14.6 (`coverage 7.18.0`) across `3,144` executable statements:

- **Overall Backend Coverage**: **81%** (`2,538 / 3,144` statements covered)

### Critical Business Logic & Security Module Coverage

| Module | Statements | Missed | Coverage | Role |
|---|---|---|---|---|
| `app/analytics/contracts.py` | 14 | 0 | **100%** | Safe zero-denominator math |
| `app/analytics/engine.py` | 122 | 3 | **98%** | KPI aggregation, CTR coverage, recommendations |
| `app/domain/money.py` | 36 | 2 | **94%** | Integer paise & INR formatting |
| `app/domain/campaign_economics.py` | 61 | 6 | **90%** | Contribution profit & break-even sales |
| `app/domain/offers.py` | 115 | 13 | **89%** | Margin-protected discount bounds & blocking |
| `app/middleware/error_handlers.py` | 44 | 1 | **98%** | Error envelope & `X-Request-ID` sanitization |
| `app/middleware/security.py` | 120 | 15 | **88%** | Security headers, payload limits, rate limiting |
| `app/ai/provider.py` | 25 | 0 | **100%** | Honest AI readiness reporting |
| `app/ai/dependencies.py` | 13 | 0 | **100%** | Pooled HTTP client & cache DI |
| `app/ai/cache.py` | 55 | 8 | **85%** | Tenant-isolated TTL/LRU AI cache |
| `app/api/tracking.py` | 39 | 3 | **92%** | Tracking links, redemptions, funnel endpoints |
| `app/api/public.py` | 88 | 6 | **93%** | Public promo page, event ingestion, isolated demo |
| `app/services/tracking_service.py` | 162 | 30 | **81%** | Deduplication, bot filter, funnel attribution |
| `app/auth/verifier.py` | 82 | 16 | **80%** | Cryptographic JWT verification |

*Note*: `app/ai/generator.py` reports 45% in the offline default unit run because live Gemini HTTP transport branches execute during `MARKETMATE_LIVE_AI_TEST=1` rather than offline default CI runs.

---

## 3. Continuous Integration (`.github/workflows/ci.yml`)

GitHub Actions CI enforces on every push and pull request:
- **Backend**: `ruff check`, `mypy --config-file pyproject.toml app`, `bandit -r app -ll`, `pip-audit -r requirements.txt`, and `pytest --cov=app --cov-fail-under=75`.
- **Frontend**: `npm audit --audit-level=high`, `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build`.
- No test credentials or secrets are committed or required by default CI.
