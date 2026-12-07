# AGENTS.md — Mandatory Engineering Rules for MarketMate AI

Every coding agent (Antigravity Carbon, Antigravity Neon, DeepSeek, Codex, or any human/AI contributor) MUST read `AGENTS.md` and `PROJECT_STATE.md` before modifying any file.

## 1. Non-Negotiable Cost Policy
- Total additional monetary expenditure must remain **₹0**.
- Use only free/open-source libraries, Supabase Free plan, and an approved free-tier Gemini model (`gemini-2.5-flash` or configured free-tier model).
- Never enable paid billing, paid endpoints, paid templates, or silent fallbacks to paid models.

## 2. Locked Technology Stack
- **Frontend**: React, TypeScript (strict), Vite, Tailwind CSS, shadcn-style UI primitives, Lucide icons, Recharts, React Router, `@supabase/supabase-js`, `@fontsource-variable/inter`.
- **Backend**: Python FastAPI, Uvicorn, Pydantic, HTTPX, PyJWT[crypto], Pandas (Stage 04 analytics).
- **Database**: Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS), version-controlled SQL migrations in `supabase/migrations/`.
- **Testing**: Pytest (backend), Vitest (frontend), Playwright (E2E + responsive visual verification).
- **Prohibited**: Express, SQLite, Firebase, MongoDB, Redis, Docker, Kubernetes, TensorFlow, PyTorch, or extra microservices. Exactly one application backend exists: Python FastAPI.

## 3. Architecture & Security Boundaries
- Frontend handles presentation, Supabase Auth UI, client validation, and REST API calls to FastAPI.
- Frontend must NEVER contain AI API keys, Supabase `service_role` keys, or JWT secrets. Only deliberately public `VITE_*` variables are permitted.
- FastAPI must cryptographically verify the `Authorization: Bearer <token>` JWT (issuer, audience, expiry, signature) and derive the acting user from the verified token — NEVER trust a `user_id` from a request body.
- All user CRUD calls to Supabase Data API must forward the user's Bearer token so PostgreSQL RLS stays active. Never use `service_role` for ordinary user CRUD. Never disable RLS to fix errors.
- All financial amounts are stored in **integer paise** (`1 INR = 100 paise`). Discount percentages are stored in **integer basis points** (`100 bps = 1.00%`). Never use floating-point or LLM output for financial math.
- AI outputs must pass Pydantic schema validation, have bounded timeouts/retries, and explicitly label `ai_generated` vs `fallback_template` vs `ai_inferred`.

## 4. UI/UX Design Rules
- Calm, mature SaaS aesthetic inspired by Linear, Stripe, Notion, and Attio.
- Fixed palette: Canvas `#F8F9FB`, Surface `#FFFFFF`, Text `#171717`, Muted `#737373`, Border `#E5E7EB`, Primary Accent `#166534` (hover `#14532D`, soft `#EAF2EB`). Semantic amber/red only for warnings/errors.
- Locally bundled Inter font (`@fontsource-variable/inter`) with system fallback. No external font CDNs.
- Prohibited: purple/rainbow gradients, neon glows, glassmorphism, floating blobs, sparkle icons, emoji navigation, fake analytics, nonfunctional buttons.

## 5. Verification & Git Rules
- Never claim a test or build passed without running it.
- Never suppress TypeScript errors, weaken validation, or bypass RLS/auth checks to pass tests.
- Never commit `.env` files or secrets. Never force-push.
- Update `PROJECT_STATE.md` and `REQUIREMENTS.md` at the end of every stage before creating a clean checkpoint commit.
