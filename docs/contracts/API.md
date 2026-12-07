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

## Stage 00 & Stage 01 Endpoints
- `GET /api/health` (Public): Live backend status, Python version, uptime, Supabase connectivity + JWKS mode + `schema_ready`, and AI provider readiness.
- `GET /api/auth/me` (Protected): Validates `Authorization: Bearer <supabase_access_token>` via Supabase ES256 JWKS (or HS256 fallback).
- `GET /api/businesses` (Protected): Lists businesses owned by the verified JWT `sub` via user-scoped Supabase PostgREST + RLS.
- `POST /api/businesses` (Protected): Creates a business profile (`marketing_budget_paise` as strict non-negative integer; `owner_id` derived strictly from verified JWT).
- `GET /api/businesses/{business_id}` (Protected): Returns a single owned business (`404` if not owned/missing).
- `PUT /api/businesses/{business_id}` (Protected): Updates owned business fields.
- `GET /api/products?business_id=<uuid>&active_only=<bool>` (Protected): Lists products for an owned business with Python-calculated `unit_gross_profit_paise` and `unit_gross_margin_pct`.
- `POST /api/products` (Protected): Creates a product (`selling_price_paise`, `variable_cost_paise` in integer paise).
- `PUT /api/products/{product_id}` (Protected): Updates an owned product.
- `DELETE /api/products/{product_id}` (Protected): Deletes an owned product.

## Planned Endpoints (Stages 02–04)
- Stage 02: `/api/customer-segments`, `/api/campaigns`, `/api/content`
- Stage 03: `/api/offers`, `/api/offers/simulate`
- Stage 04: `/api/performance`, `/api/analytics/summary`, `/api/recommendations`
