# MarketMate AI — API Contract

## Standard Response Envelope

All JSON endpoints return one of two consistent envelopes with an `X-Request-ID` response header.

### Success
```json
{
  "ok": true,
  "data": {},
  "meta": {
    "request_id": "uuid",
    "timestamp": "2026-12-07T09:00:00Z"
  }
}
```

### Error
```json
{
  "ok": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication is required to access this resource.",
    "details": null
  },
  "meta": {
    "request_id": "uuid",
    "timestamp": "2026-12-07T09:00:00Z"
  }
}
```

## Authentication model

Every endpoint marked **Protected** requires `Authorization: Bearer <supabase_access_token>`. FastAPI verifies issuer, audience, expiry, signature (ES256 JWKS preferred; legacy HS256 fallback), `role = authenticated`, and a UUID subject. The acting user is always derived from the verified token, never from request-body fields.

Supabase Data API calls forward the user's bearer token so Row Level Security remains authoritative. The backend never uses `service_role` for ordinary user CRUD and never disables RLS.

## Health

- `GET /api/health` (Public, optional bearer token): liveness plus integration readiness.
  - `status` is API liveness (`"ok"`).
  - `readiness` is `"ready" | "degraded" | "blocked"` and is distinct from liveness.
  - `readiness_reasons` lists blockers/degradations.
  - `supabase` reports `configured`, `auth_verification_mode`, `live_connectivity`, `schema_status` (`ready | incomplete | unverified | unconfigured | unknown`), `schema_ready` (nullable), `schema_version`, `authenticated_crud` (`verified | failed | unverified | unconfigured`), and `detail`.
  - A schema probe rejected with HTTP 401/403 is classified `unverified`, never `ready`.
  - `ai` reports `configured`, `provider`, `model`, `mode` (`configured_unverified | fallback_only`), and `detail`. A configured key alone does not prove a live generation.

## Auth and businesses

- `GET /api/auth/me` (Protected): Returns the verified token identity.
- `GET /api/businesses` (Protected): Lists businesses owned by the verified JWT subject.
- `POST /api/businesses` (Protected): Creates a business profile. `owner_id` is derived from the token; `marketing_budget_paise` is a strict non-negative integer.
- `GET /api/businesses/{business_id}` (Protected): Returns an owned business (`404` if missing or not owned).
- `PUT /api/businesses/{business_id}` (Protected): Updates owned business fields.
- `DELETE /api/businesses/{business_id}` (Protected): Deletes an owned business. Child rows cascade according to the schema FKs.

## Products

- `GET /api/products?business_id=<uuid>&active_only=<bool>` (Protected): Lists products for an owned business with Python-calculated `unit_gross_profit_paise` and `unit_gross_margin_pct`.
- `POST /api/products` (Protected): Creates a product. `selling_price_paise` and `variable_cost_paise` are integer paise.
- `PUT /api/products/{product_id}` (Protected): Updates an owned product.
- `DELETE /api/products/{product_id}` (Protected): Deletes an owned product.

## Campaigns, segments, and content

- `POST /api/campaigns/generate` (Protected): Generates a campaign preview with `generation_source` set to `ai_generated` or `fallback_template`. Live AI failures are categorized and labelled; financial fields always come from the request/deterministic code.
- `GET /api/campaigns?business_id=<uuid>` (Protected): Lists campaigns for an owned business, including `product_ids` and activities.
- `POST /api/campaigns` (Protected): Saves a campaign bundle through the `save_campaign_bundle(jsonb)` PostgREST RPC. The RPC is `SECURITY INVOKER`, runs in one transaction, and inserts the campaign, product links, activities, segments, and generated contents atomically. Any failure rolls back the whole bundle.
- `PATCH /api/campaigns/{campaign_id}` (Protected): Updates campaign fields. The response contains the campaign's actual `product_ids`.
- `DELETE /api/campaigns/{campaign_id}` (Protected): Deletes an owned campaign.
- `GET /api/customer-segments?business_id=<uuid>` (Protected): Lists audience hypotheses labelled `ai_inferred`, `user_provided`, or `fallback_template`.
- `POST /api/contents/generate` (Protected): Generates one Instagram caption, Reel hook, or WhatsApp message with explicit generation-source labelling.
- `GET /api/contents?business_id=<uuid>&campaign_id=<uuid?>` (Protected): Lists saved generated content.
- `POST /api/contents` (Protected): Saves generated content.

## Offers

All offer maths runs server-side in integer paise and basis points. Unsafe or loss-making offers are rejected.

- `POST /api/offers/simulate` (Protected): Simulates price, profit, and margin-safe discount bounds.
- `GET /api/offers?business_id=<uuid>&campaign_id=<uuid?>` (Protected): Lists saved offers.
- `POST /api/offers` (Protected): Saves a validated offer snapshot.

## Analytics

- `GET /api/analytics/dashboard?business_id=<uuid>&campaign_id=<uuid?>&include_demo=<bool>` (Protected): Returns summary KPIs, charts, and recommendations for an owned business. `include_demo` defaults to `false`. The response exposes `data_scope` (`genuine_only | include_demo`), `record_count`, `demo_record_count`, `excluded_demo_count`, duplicate counts, included data sources, and impressions/CTR coverage. Reach is reported as summed daily reach, not unique people.
- `POST /api/performance` (Protected): Creates a manual daily performance record for an owned campaign.
- `PUT /api/performance/{record_id}` (Protected): Updates an owned performance record. `null` is accepted only for nullable metrics such as impressions; core metrics reject `null`.
- `POST /api/recommendations/save/{campaign_id}?include_demo=<bool>` (Protected): Persists deterministic recommendations for an explicit owned campaign. There is no implicit "first campaign" fallback.

## Demo workspace

- `POST /api/demo/seed-sample-cafe` (Protected): Creates an explicitly labelled fictional sample workspace (Monsoon Brew Café) without overwriting existing user records. Its performance rows use `data_source = "demo"` and are excluded from genuine analytics by default.

## Scheduled / future endpoints

No additional scheduled endpoints are part of Stage 07. Any future endpoint must preserve the same JWT verification, RLS, integer-money, and response-envelope rules.
