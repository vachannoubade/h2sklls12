# MarketMate AI — Project State

**Current stage**: Stage 07 — Recovery & Hardening
**Status**: PARTIAL — implementation and local verification complete; live schema application and live AI verification remain blocked by missing operator credentials/access.
**Last updated**: 2026-12-07

## Stage 07 outcome

The existing seven-feature Stage 00–06 application was recovered and hardened without rebuilding it or changing the locked stack. Confirmed defects A–I were fixed, additional security/correctness hardening was added, and genuine regression tests were introduced.

The application must **not** be described as fully live-ready in this workspace. Direct checks against the configured Supabase project show that the public schema is still absent, and no Gemini API key is configured. `/api/health` reports `readiness: "blocked"` (schema missing) or `"degraded"` (AI fallback) instead of claiming readiness.

## Implemented modules (7/7)

1. **Authentication, onboarding & product catalog** — Supabase email/password auth, ES256 JWKS verification, protected routes, workspace switcher, integer-paise pricing and unit-margin calculation.
2. **AI + fallback campaign planner** — server-side free-tier Gemini adapter (`gemini-2.5-flash` by default), bounded deadlines/retries, strict Pydantic and semantic validation, explicit `ai_generated` / `fallback_template` labels, and deterministic English/Hindi/Marathi fallback.
3. **Customer insights** — audience hypotheses labelled `ai_inferred` or `fallback_template`, never presented as verified research.
4. **Content studio** — Instagram captions, Reel hooks, and WhatsApp messages in English, Hindi, and Marathi with copy/save/regenerate flows.
5. **Profit protection & smart offers** — integer-paise and basis-point maths, conservative rounding, margin-safe discount caps, server-side rejection of unsafe offers.
6. **Analytics & improvement intelligence** — manual performance logging, safe zero-denominator KPIs, Recharts graphs, and deterministic recommendations that separate observations from experiments.
7. **Confirmation-gated sample café** — explicitly labelled demo workspace; demo performance rows are excluded from genuine analytics by default.

## Stage 07 fixes

- **Health/readiness** — liveness separated from readiness; schema readiness uses the data-free `marketmate_schema_status()` RPC; HTTP 401/403 probes are `unverified`, never `ready`; authenticated read verification added; AI credentials are `configured_unverified`.
- **Atomic campaign saves** — `save_campaign_bundle(jsonb)` (`SECURITY INVOKER`, one PostgREST transaction) replaces sequential writes and compensating cleanup. A failure rolls back the campaign and every child row.
- **Campaign product IDs** — campaign updates return the actual linked `product_ids` instead of `[]`.
- **Analytics input defaults** — fake pre-filled metric values removed; date uses local time; form resets after save; recommendation snapshots require an explicit campaign scope.
- **Demo contamination** — analytics defaults to genuine-only data, reports `demo_record_count` and `excluded_demo_count`, and only includes demo rows on explicit UI/API opt-in. Public performance writes cannot label rows `demo`.
- **HTTP efficiency/correctness** — one lifespan-managed pooled `httpx.AsyncClient` with bounded timeouts/connection limits; paginated reads with stable ordering; bounded result-set guard (`413`); RPC helper forwards the user token.
- **Analytics correctness** — impressions coverage, CTR coverage (`complete/partial/unavailable`), duplicate detection, included data sources, summed-reach disclosure, and small-sample recommendation downgrades.
- **AI resilience** — overall deadline, max attempts capped, no retry for auth/model errors, Retry-After support, strict activity/content/segment validation, and honest fallback labels.
- **JWT hardening** — UUID subject validation, `role == "authenticated"` enforcement, 5-second JWKS timeout.
- **Cleanup/API completeness** — owner-scoped delete endpoints for businesses and campaigns, used by live-test cleanup.
- **Documentation/test honesty** — README, API contract, and data-model docs corrected; the mocked Playwright spec is renamed and clearly labelled; screenshots go to gitignored test artifacts.

## Verification snapshot (2026-12-07)

| Check | Command | Result |
| --- | --- | --- |
| Backend lint | `python -m ruff check app tests scripts` | Pass |
| Backend tests | `python -m pytest -q` | **22 passed, 1 skipped** |
| Frontend typecheck | `npm run typecheck` | Pass |
| Frontend lint | `npm run lint` | Pass |
| Frontend unit tests | `npm run test` | **3 passed** |
| Frontend build | `npm run build` | Pass (1,090.36 kB JS chunk; >500 kB warning only) |
| Mocked Playwright | `npx playwright test` | **2 passed** (1 real health/protected-route test, 1 mocked UI test) |
| Analytics benchmark | `benchmark_analytics.py --rows 10000 --runs 5` | Median ≈ 19–22 ms across three local runs |

The skipped test is the opt-in live Supabase integration test. It skips because `MARKETMATE_LIVE_TEST`, `MARKETMATE_TEST_EMAIL`, and `MARKETMATE_TEST_PASSWORD` are not set.

## Live environment evidence

- Supabase Auth health: HTTP 200.
- Supabase JWKS: HTTP 200, one ES256 key.
- Supabase REST `public.businesses`: HTTP 404 `PGRST205` — migrations are not applied.
- `backend/.env` contains a project URL and publishable key; `GEMINI_API_KEY` is empty.
- No Supabase CLI, `psql`, access token, `service_role` key, or management connector is available locally, so the agent cannot run DDL.

## Blockers / required operator actions

1. **Apply migrations** `0001_initial_schema.sql`, `0002_rls_and_grants.sql`, and `0003_atomic_campaign_bundle.sql` in the Supabase SQL Editor.
2. **Add a free-tier Gemini key** to `backend/.env` (`GEMINI_API_KEY`) if live AI generation is required.
3. **Run the live integration test** with a dedicated account:
   `MARKETMATE_LIVE_TEST=1`, `MARKETMATE_TEST_EMAIL`, `MARKETMATE_TEST_PASSWORD`, optionally a second account for cross-user RLS, and optionally `MARKETMATE_REQUIRE_LIVE_AI=1`.

Until these are done, Stage 07 remains **PARTIAL**, not complete.

## Known limitations

- `save_campaign_bundle()` has not been executed against PostgreSQL in this environment; its SQL is reviewed but live execution is pending.
- Live RLS and cross-user denial are proven only by the gated integration test once credentials exist; the local pytest suite uses a fake PostgREST surface.
- The Playwright workspace test is a UI-state test with intercepted responses. It is not live E2E proof.
- The production JS bundle exceeds Vite's 500 kB warning threshold; this is a performance warning, not a build failure.
- Reach is summed daily reach, not unique people. The UI and API disclose this.
- No load/soak testing has been performed.

## Documentation

- `README.md` — accurate setup, verification, limitations.
- `docs/reports/STAGE_07_AUDIT.md` — defect-by-defect audit and evidence.
- `docs/contracts/API.md` — current endpoint contract.
- `docs/contracts/DATA_MODEL.md` — schema, RLS, and RPC contract.
