# MarketMate AI — Project State

**Current stage**: Final Cloud Verification & Release (`competition-hardening` branch)
**Status**: **LIVE SUPABASE SCHEMA (`0004`, 13/13 RLS TABLES) & LIVE GEMINI VERIFIED** — Awaiting two authorized Supabase test accounts for live 2-account RLS workflow execution and free cloud host deployment (`render.yaml` ready) before merging into `main`.
**Last updated**: 2026-12-07

## Live Cloud Verification Snapshot (2026-12-07)

| Check | Status | Evidence |
|---|---|---|
| **Supabase Migrations `0001`–`0004`** | **VERIFIED LIVE** | `marketmate_schema_status()` returned `HTTP 200`, `schema_version: "0004"`, all **13/13 tables** `present: true` and `rls_enabled: true` |
| **Supabase `anon` Table Lockdown** | **VERIFIED LIVE** | Direct REST reads to `businesses`, `campaign_links`, `campaign_events`, `campaign_redemptions` returned `HTTP 401 (42501 permission denied)` |
| **Supabase Public Tracking RPCs** | **VERIFIED LIVE** | `get_public_promo_page` returned `200 null` on unknown slug; `record_public_campaign_event` rejected invalid `sale` event type with `HTTP 400 (22023)` |
| **Google Gemini (`gemini-3.5-flash-lite`)** | **VERIFIED LIVE** | `MARKETMATE_LIVE_AI_TEST=1` passed in 35.82s (5-day campaign plan + Hindi caption + evidence-based recommendations, zero mocks) |
| **Two-Account Live RLS + Full Workflow** | **PENDING TEST ACCOUNTS** | `mailer_autoconfirm: false` on Supabase Auth and no `MARKETMATE_TEST_EMAIL` / `_B` configured locally; expanded live test ready in `backend/tests/test_live_integration.py` |
| **Single-Origin Cloud Deployment** | **CONFIGURED (`render.yaml`, `Procfile`)** | Zero-cost Render Free Blueprint + `AuthContext` dynamic `window.location.origin` redirect ready; no cloud hosting token authenticated locally |

## Local Verification & Security Snapshot

- **Backend**: Ruff 0 errors, Mypy strict 0 errors (60 files), Bandit 0 issues (0 High/Med/Low), pip-audit 0 CVEs, Pytest 32 passed / 2 skipped (81% overall coverage; 98% analytics; 90–94% financial math).
- **Frontend**: TypeScript 0 errors, ESLint 0 errors, npm audit **0 vulnerabilities**, Vitest 4 passed, Vite production build **52.13 kB** entry (`17.12 kB` gzip, 0 warnings), Playwright + `@axe-core/playwright` 3 passed (**0 serious/critical WCAG 2.1 AA violations** across all 12 screens).
- **Lighthouse (Local Production Build)**:
  - Landing (`/`): Performance **91**, Accessibility **100**, Best Practices **100**, SEO **100**
  - Interactive Demo (`/demo`): Performance **88**, Accessibility **100**, Best Practices **100**, SEO **100**
  - Public QR Promo (`/p/demo-monsoon-cold-coffee`): Performance **89**, Accessibility **100**, Best Practices **100**, SEO **100**

## Remaining Blockers Before Merging `competition-hardening` into `main`

1. Create two confirmed test accounts in Supabase Auth (`Auto Confirm User = ON`) and run `test_live_integration.py` with `MARKETMATE_LIVE_TEST=1` and `MARKETMATE_REQUIRE_LIVE_AI=1`.
2. Deploy via [render.yaml](render.yaml) (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)), verify the live public HTTPS URL, and record it in `README.md`.
3. Merge verified `competition-hardening` into `main` (fast-forward / merge commit, no force-push).
