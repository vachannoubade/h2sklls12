# MarketMate AI — Free Single-Origin Cloud Deployment Guide

MarketMate AI runs as a **single-origin production application**: Python FastAPI serves both `/api/*` endpoints and the compiled React/Vite SPA (`frontend/dist`), eliminating cross-origin cookie/CORS complexity and staying within **₹0 free-tier limits**.

---

## Option A: Render Free Web Service (Recommended — 1-Click Blueprint)

1. Push the repository to GitHub (`https://github.com/vachannoubade/h2sklls12`).
2. Open [Render Dashboard](https://dashboard.render.com/) → **New** → **Blueprint** → connect `vachannoubade/h2sklls12`.
3. Render automatically detects [`render.yaml`](../render.yaml) on the **Free** plan (`plan: free`, ₹0 billing).
4. Set the required environment variables in the Render service dashboard (never commit them):
   - `SUPABASE_URL`: `https://kqfcinsdtruxbtnyepwf.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY`: your Supabase publishable (`anon`) key
   - `GEMINI_API_KEY`: your free-tier Google AI Studio API key (backend-only; never prefixed with `VITE_`)
   - `VITE_SUPABASE_URL`: `https://kqfcinsdtruxbtnyepwf.supabase.co` (used during `npm run build`)
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: your Supabase publishable (`anon`) key (public)
   - `CORS_ORIGINS`: `https://<your-render-service>.onrender.com`
5. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to `https://<your-render-service>.onrender.com`
   - Add `https://<your-render-service>.onrender.com/**` to **Redirect URLs**.
6. Verify live production endpoints:
   - `GET https://<your-render-service>.onrender.com/api/health` → `schema_ready: true`, `schema_version: "0004"`, `python_version: null`, `auth_verification_mode: "redacted"`.
   - `GET https://<your-render-service>.onrender.com/` → Public Landing Page.
   - `GET https://<your-render-service>.onrender.com/demo` → Isolated Public Sample Demo.
   - `GET https://<your-render-service>.onrender.com/p/demo-monsoon-cold-coffee` → Public QR Promo Page.

## Notes on Rate Limiting Under Single-Worker Free Hosting
- `render.yaml` runs a single Uvicorn worker (`plan: free`), so the in-memory sliding-window `RateLimitMiddleware` and `TenantScopedAICache` apply across all requests served by the live instance without requiring Redis.
- Render Free Web Services sleep after 15 minutes of inactivity; the first cold request wakes the instance within ~25–45 seconds.
