# MarketMate AI — System Architecture

## Architectural Style
Modular monolith with clear separation of concerns:
- **Frontend (`frontend/`)**: React + TypeScript + Vite SPA. Connects to Supabase Auth for session management and communicates with FastAPI via `/api/*` (Vite dev proxy in development; single-process FastAPI static serving in production).
- **Backend (`backend/`)**: Single Python FastAPI application handling JWT verification, request validation, deterministic business calculations, Python analytics, AI provider orchestration, and user-scoped Supabase PostgREST access.
- **Database (`supabase/migrations/`)**: Authoritative Supabase PostgreSQL schema with composite foreign keys and strict Row Level Security (RLS) across all 10 tables.

## Request & Data Flow
1. User authenticates via Supabase Auth JS client (`@supabase/supabase-js`) in the React frontend.
2. Frontend attaches `Authorization: Bearer <access_token>` to FastAPI API requests.
3. FastAPI `SupabaseTokenVerifier` cryptographically validates the JWT via Supabase JWKS (`ES256`/`RS256`) or configured `HS256` secret, checking signature, `iss`, `aud`, `exp`, and `sub`.
4. FastAPI services execute deterministic Python rules (integer paise / Decimal) or call the server-side AI provider adapter (`backend/app/ai/`).
5. FastAPI repositories (`SupabaseDataClient`) forward the user's Bearer token + publishable key to Supabase PostgREST so PostgreSQL RLS enforces business ownership on every SELECT, INSERT, UPDATE, and DELETE.
6. FastAPI returns a consistent JSON envelope (`{ ok, data, meta }` or `{ ok, error, meta }`) with `X-Request-ID`.

## Module Responsibilities
- `backend/app/config/`: Environment settings (`pydantic-settings`), secret isolation.
- `backend/app/auth/`: JWT cryptographic verification and FastAPI `get_current_user` dependency.
- `backend/app/api/`: HTTP route handlers (`/api/health`, `/api/auth/me`, and future domain routers).
- `backend/app/services/`: Business orchestration layer.
- `backend/app/repositories/`: User-scoped Supabase Data API access.
- `backend/app/domain/`: Deterministic monetary math (integer paise, INR formatting, offer snapshots).
- `backend/app/analytics/`: Deterministic Python analytics contracts (safe division, null on undefined denominators).
- `backend/app/ai/`: Provider-independent AI interface, configuration boundary, and future structured JSON + fallback engine.
- `backend/app/middleware/`: Request ID propagation and centralized exception-to-JSON error mapping.
