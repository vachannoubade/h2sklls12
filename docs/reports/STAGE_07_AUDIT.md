# Stage 07 — Recovery & Hardening Audit

**Project**: MarketMate AI
**Date**: 2026-12-07
**Branch**: `stage-07-hardening` (from baseline `b84bc23`)
**Verdict**: **PARTIAL** — code and local tests are green; live Supabase schema, live RLS writes, and live Gemini remain unverified because the environment lacks DDL access and a Gemini key.

This audit treats earlier “final MVP / live-ready” claims as untrusted until demonstrated. No route interception, synthetic token, hardcoded JSON, or mocked repository is used for any claim of live behaviour.

---

## 1. Method and scope

1. Read `AGENTS.md`, `PROJECT_STATE.md`, `README.md`, architecture/contracts, and inventoried the tracked application.
2. Probed the configured Supabase project over HTTPS without printing credentials.
3. Reviewed backend auth, repositories, services, AI adapter, analytics engine, SQL migrations, frontend data flows, and tests.
4. Reproduced the confirmed defects, fixed them, and added regression tests.
5. Ran backend lint/tests, frontend typecheck/lint/tests/build, the Playwright suite, and a local analytics benchmark.
6. Re-checked docs and test names so they no longer overstate what was verified.

Out of scope: rebuilding the application, changing the locked stack, adding paid services, resetting the database, or using `service_role` for user CRUD.

---

## 2. Confirmed defects A–I

### A. Health readiness was falsely optimistic

**Confirmed**
- Schema readiness was inferred from a plain `public.businesses` request, and HTTP `200`, `401`, or `403` were all treated as `schema_ready = True`.
- A rejected request was therefore reported as proof of a working schema.
- Liveness (`status`) was conflated with integration readiness.
- No authenticated read was verified, and configured AI credentials were labelled `live_ready` without a live call.

**Fix**
- `marketmate_schema_status()` now returns data-free table/RLS metadata (`0003`).
- `/api/health` returns separate `status` (liveness) and `readiness` (`ready | degraded | blocked`) plus `readiness_reasons`.
- Schema status is `ready | incomplete | unverified | unconfigured | unknown`; HTTP 401/403 is `unverified`, never ready.
- Optional bearer authentication enables an RLS-scoped read probe (`authenticated_crud`).
- AI mode is `configured_unverified` until a real generation succeeds.

**Evidence**
- `backend/tests/test_health.py`: rejected probe stays unverified; missing function/table returns incomplete; verified schema + authenticated read returns ready.
- Live probe (no auth): `public.businesses` → HTTP 404 `PGRST205`.

---

### B. Campaign saves were not atomic

**Confirmed**
- The old service inserted the campaign first, then links, activities, segments, and content in separate Data API requests.
- On failure it attempted a compensating campaign delete. If that delete failed, partial data remained.
- A failure could therefore be reported as rolled back while child rows survived.

**Fix**
- Added `save_campaign_bundle(jsonb)` in `supabase/migrations/0003_atomic_campaign_bundle.sql`.
- It is `SECURITY INVOKER`, uses `auth.uid()`, validates business/product ownership, and inserts the entire bundle in one PostgREST transaction.
- The service now calls the RPC and treats a raised error as an already-rolled-back transaction.
- `SET search_path = pg_catalog, pg_temp` and schema-qualified objects harden both functions.

**Evidence**
- `backend/tests/test_full_closed_loop.py` injects a child-insert failure and asserts campaigns, links, segments, and contents all remain at their pre-save counts.
- The fake DB emulates snapshot rollback specifically to prove the service path, not PostgreSQL itself.

**Residual risk**
- The SQL function has not been executed against live PostgreSQL in this environment. Migration `0003` must be applied and the live test run before claiming live transactional proof.

---

### C. Campaign updates discarded `product_ids`

**Confirmed**
- `PATCH /api/campaigns/{id}` returned `product_ids: []` even when product links existed.

**Fix**
- The update path now reads `campaign_products` in parallel with activities, filters by campaign, and returns the real UUIDs.
- The fake DB and live integration test assert the saved/updated IDs.

**Evidence**
- `backend/tests/test_full_closed_loop.py` asserts `product_ids == [prod_id]` after activation.
- `backend/tests/test_live_integration.py` asserts the same against live PostgreSQL when enabled.

---

### D. Analytics form contained fake presets and fragile state

**Confirmed**
- The manual performance form was pre-filled with `250` reach, `380` impressions, `32` engagements, `18` clicks, `3` conversions, `₹200` spend, and `₹540` revenue.
- These example values could be submitted accidentally and could be mistaken for real analytics.
- The date used `toISOString()`, which is UTC and can be off by one day in IST.
- Fields were not reset after save, and campaign selection could leak across workspaces.

**Fix**
- All metric inputs start empty; save is blocked until valid values are entered.
- Date uses a local-time ISO helper.
- Form metrics and date reset after create/update; editing state and campaign scope reset on workspace change.
- The form no longer auto-selects a stale campaign.

**Evidence**
- `frontend/src/pages/AnalyticsPage.tsx`.
- Frontend unit tests render the shell; the mocked Playwright test exercises the analytics page layout.

---

### E. Demo rows silently contaminated genuine analytics

**Confirmed**
- The analytics engine counted every performance row, including `data_source = "demo"`.
- The dashboard exposed only `demo_record_count` after inclusion, without telling the user that demo rows were mixed into KPIs.
- The public performance-create contract allowed clients to submit `data_source = "demo"`.

**Fix**
- Dashboard defaults to `include_demo=false`; demo rows are excluded and counted in `excluded_demo_count`.
- Response includes `data_scope`, `included_data_sources`, duplicate count, impressions coverage, and CTR coverage.
- Public performance writes accept only `manual` or `csv_import`; only the confirmation-gated seeder creates demo rows.
- Analytics UI requires an explicit “Include labelled demo data” checkbox and displays a clear amber notice.
- Overview deliberately includes demo data for the sample workspace and displays its own label.

**Evidence**
- `backend/tests/test_full_closed_loop.py`: 14 demo rows + 1 manual row → default dashboard reports 1 record and 14 excluded; opt-in reports 15 and 14 demo.
- `frontend/src/pages/AnalyticsPage.tsx`: explicit toggle/reset/empty state messaging.

---

### F. Recommendation snapshots silently scoped to the first campaign

**Confirmed**
- The UI used `filterCampaignId || campaigns[0]?.id`, so “Save snapshot” could persist against an unrelated first campaign when the scope was “All workspace campaigns”.

**Fix**
- Snapshot saving requires an explicit single-campaign filter.
- The button is replaced by an instruction when no campaign is selected.
- Backend persistence remains path-scoped by `campaign_id`; no first-campaign fallback exists server-side.
- `include_demo` is forwarded to the snapshot request so its scope matches the viewed KPIs.

**Evidence**
- `frontend/src/pages/AnalyticsPage.tsx` (`handlePersistRecs`).
- `backend/app/api/analytics.py`, `backend/app/services/analytics_service.py`.

---

### G. Supabase HTTP client was per-request, unpaginated, and order-unstable

**Confirmed**
- Every repository request created a new `httpx.AsyncClient`, adding connection/TLS overhead.
- List endpoints issued one request and silently accepted Supabase’s row cap (default 1000), so analytics and lists could be truncated.
- Ordering lacked a stable tiebreaker, so pagination could skip/duplicate rows.
- Health checks also created throwaway clients.

**Fix**
- One lifespan-managed pooled `AsyncClient` per process, with connect/read/write/pool timeouts and connection limits.
- Per-request Authorization headers, no token stored on the shared client.
- `request_all_as_user()` paginates in bounded pages (100 rows, max 100 pages) and raises `413 RESULT_SET_TOO_LARGE` rather than truncating.
- All list queries add stable `id.asc` tiebreakers.
- `call_rpc_as_user()` forwards the user token and maps PostgREST/Postgres errors.

**Evidence**
- `backend/tests/test_supabase_client.py`: 225 rows are fetched across 3 pages; RPC forwards the bearer token and returns JSON.
- Local benchmark is CPU-only; no live network benchmark is claimed.

---

### H. Analytics correctness and update contracts were weak

**Confirmed**
- CTR used a boolean “any impressions” flag; partial impressions coverage was presented as if complete.
- Impressions coverage, duplicate rows, and included data sources were not disclosed.
- Reach could be read as unique people even though it is summed daily reach.
- Small samples could produce high-confidence recommendations.
- `PUT /api/performance/{id}` accepted explicit `null` for NOT NULL metrics, producing avoidable database errors.

**Fix**
- Added `impressions_record_count`, `impressions_coverage_pct`, and `ctr_coverage` (`complete | partial | unavailable`).
- Added `duplicate_record_count`, `included_data_sources`, `reach_aggregation = summed_daily_reach`, and `unique_reach_available = false`.
- Recommendations are downgraded with a limited-sample note below 3 records.
- Explicit `null` is rejected for required metrics; `impressions` remains nullable by design.
- Analytics loads products/campaigns in parallel.

**Evidence**
- `backend/tests/test_full_closed_loop.py`: null `reach` → 422; null `impressions` → 200.
- `frontend/src/pages/AnalyticsPage.tsx`: CTR coverage and demo-scope messaging.

---

### I. Documentation, test naming, and screenshots overstated verification

**Confirmed**
- `README.md` still described “Known Stage 00 Limitations” and claimed Stages 01–04 were pending, despite the implemented application.
- `PROJECT_STATE.md` claimed a “Final MVP” while also admitting the live workspace was blocked, and contained incorrect demo figures/encoding damage.
- The Playwright spec was named/documented as end-to-end even though its workspace test intercepted every API response and injected a synthetic session.
- Screenshots were written to an untracked `frontend/docs/reports/screenshots` duplicate of the canonical root documentation folder.

**Fix**
- README rewritten with accurate setup, migration order, test meaning, live-test instructions, benchmark, and limitations.
- API and data-model contracts updated for health, delete endpoints, RPCs, demo scope, and migration `0003`.
- Playwright spec renamed `ui-mocked.spec.ts`; the mocked test now says explicitly that it is not live auth/RLS/DB proof.
- Screenshots write to gitignored `frontend/test-results/mocked-ui-screenshots/` with `mocked-*` names.
- `PROJECT_STATE.md` now states PARTIAL and identifies the exact blockers.

**Evidence**
- `README.md`, `docs/contracts/API.md`, `docs/contracts/DATA_MODEL.md`, `PROJECT_STATE.md`.
- `frontend/tests/e2e/ui-mocked.spec.ts`.

---

## 3. Additional hardening (J–L)

### J. AI generation resilience and honesty

- Added `AI_OVERALL_TIMEOUT_SECONDS` (20 s default) and `AI_MAX_OUTPUT_TOKENS` (3000 default).
- One deadline covers retries; each attempt is bounded by the remaining time.
- No retry on `401/403` or `404`; `429` honours bounded `Retry-After`; 5xx retries with bounded backoff.
- Strict semantic validation: exactly one activity per campaign day, no duplicate day offsets, only selected channels, exactly three content types, expected platforms/languages, non-empty bodies, and 3–10 hashtags for Instagram/Reel.
- Added `httpx.TimeoutException` classification so timeouts are labelled correctly.
- `configured_unverified` replaces the misleading `live_ready`.

**Residual risk**: live Gemini was not called because `GEMINI_API_KEY` is empty; `gemini-2.5-flash` availability for the eventual key is unverified.

### K. JWT verification hardening

- Subject must be a UUID.
- `role` must be exactly `authenticated`; `service_role` and other tokens are rejected.
- JWKS client has a 5-second timeout.
- Optional-token handling on public health never treats an invalid token as a user.

**Evidence**: `backend/tests/test_auth.py` now asserts malformed-subject and non-authenticated-role rejection in addition to signature/expiry tests.

### L. Owner-scoped deletion for cleanup

- Added `DELETE /api/businesses/{id}` and `DELETE /api/campaigns/{id}` with ownership checks and RLS-scoped requests.
- The live integration test uses them for best-effort cleanup of its own records.
- Cross-user delete attempts are asserted as `404` in the fake closed-loop test; business deletion cascades according to schema FKs.

---

## 4. Verification evidence

Run on 2026-12-07 in this workspace.

### Backend

```text
$ backend\.venv\Scripts\python.exe -m ruff check backend\app backend\tests backend\scripts
All checks passed!

$ backend\.venv\Scripts\python.exe -m pytest backend\tests -q
22 passed, 1 skipped in 1.23s
```

The skipped test is `test_live_supabase_auth_rls_campaign_bundle_and_analytics`, gated on `MARKETMATE_LIVE_TEST`, a test email, and a test password.

### Frontend

```text
$ npm run typecheck   → pass
$ npm run lint        → pass
$ npm run test        → 3 passed
$ npm run build       → pass
```

Build output: 2,100 modules transformed; `dist/assets/index-DohdoEeE.js` = 1,090.36 kB (299.47 kB gzip). Vite emitted only the `>500 kB` chunk-size warning.

### Browser

```text
$ npx playwright test
2 passed (10.7s)
```

- Test 1 hits the real local FastAPI `/api/health` and verifies protected-route rejection.
- Test 2 renders the workspace with intercepted API responses and a synthetic session. It proves UI states/responsiveness only.

### Performance benchmark

```text
$ $env:PYTHONPATH="backend"
$ backend\.venv\Scripts\python.exe backend\scripts\benchmark_analytics.py --rows 10000 --runs 5
```

Three runs produced median values of 21.95 ms, 19.46 ms, and 21.63 ms (one warm-up run excluded). This measures the in-memory Python analytics engine only, not Supabase, HTTP, or browser performance.

---

## 5. Live environment probe

| Probe | Result | Meaning |
| --- | --- | --- |
| `GET /auth/v1/health` | HTTP 200 | Supabase Auth endpoint reachable |
| `GET /auth/v1/.well-known/jwks.json` | HTTP 200, 1 key | ES256 verification material available |
| `GET /rest/v1/businesses` | HTTP 404 `PGRST205` | Public schema has not been created |
| `GEMINI_API_KEY` | empty | Live AI cannot be called |

No Supabase CLI, `psql`, access token, `service_role` key, or management connector is available locally. A publishable key cannot execute DDL. Therefore the agent could not apply migrations or verify live RLS.

**Consequence**: the live end-to-end acceptance gate is not met. Stage 07 is PARTIAL.

---

## 6. Tests added or strengthened

- `backend/tests/test_health.py`: schema probe 401/403 never ready; PGRST202/205 incomplete; verified schema + authenticated read.
- `backend/tests/test_full_closed_loop.py`: transactional rollback across all bundle tables, real `product_ids` on update, demo exclusion/opt-in, null metric contracts, demo write-source restriction, owner-only deletes.
- `backend/tests/test_auth.py`: malformed subject and non-authenticated role rejection.
- `backend/tests/test_supabase_client.py`: multi-page reads and RPC token forwarding.
- `backend/tests/test_live_integration.py`: opt-in real Auth + FastAPI + PostgreSQL + RLS flow, including optional second-account denial and optional live-AI requirement.
- `frontend/tests/e2e/ui-mocked.spec.ts`: renamed/labelled; mocked UI screenshots are local artifacts, not committed evidence.

---

## 7. Residual risks and next steps

1. **Apply migrations** `0001`, `0002`, `0003` in the Supabase SQL Editor.
2. **Verify the RPC live** by running the gated live integration test with a dedicated account.
3. **Add a free-tier Gemini key** and run `MARKETMATE_REQUIRE_LIVE_AI=1` if live AI must be proven.
4. **Add a second test account** to prove cross-user RLS denial live.
5. **Consider code splitting** the frontend bundle if the 1.09 MB chunk becomes a UX concern.
6. **Do not describe the mocked browser test as live E2E** in future reports.
7. **Never use `service_role` or disable RLS** to work around schema or policy failures.

## 8. Verdict

The confirmed application defects A–I are fixed in code and covered by local regression tests, with additional AI/JWT/cleanup hardening. Local lint, tests, typecheck, build, and mocked browser tests pass. However, because the live schema is absent and live AI is unconfigured, the honest Stage 07 verdict is **PARTIAL**, pending the operator steps above.
