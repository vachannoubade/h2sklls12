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
    "timestamp": "2026-12-07T08:00:00Z"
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
    "timestamp": "2026-12-07T08:00:00Z"
  }
}
```

## Stage 00 Endpoints
- `GET /api/health` (Public): Returns live backend status, Python runtime version, uptime, Supabase configuration/connectivity status, and AI provider readiness.
- `GET /api/auth/me` (Protected): Requires `Authorization: Bearer <supabase_access_token>`. Cryptographically validates JWT signature, `iss`, `aud`, `exp`, and `sub`. Returns `401` when missing, malformed, invalid, or expired.

## Planned Endpoints (Stages 01–04)
- Stage 01: `/api/businesses`, `/api/products`
- Stage 02: `/api/customer-segments`, `/api/campaigns`, `/api/content`
- Stage 03: `/api/offers`, `/api/offers/simulate`
- Stage 04: `/api/performance`, `/api/analytics/summary`, `/api/recommendations`
