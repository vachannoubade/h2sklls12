# MarketMate AI — AI Integration Contract

## Provider Boundary (`backend/app/ai/provider.py`)
- Provider-independent `AIProvider` protocol.
- Configured via server-side environment variables: `AI_PROVIDER`, `AI_MODEL` (default `gemini-2.5-flash` free tier), `GEMINI_API_KEY`, `AI_TIMEOUT_SECONDS`, `AI_MAX_RETRIES`.
- Stage 00 implements configuration reporting only (no live LLM calls).

## Stage 02+ Guarantees
- Structured JSON responses validated strictly with Pydantic before persistence.
- Single combined structured request for related campaign strategy, customer segments, and initial content where practical.
- Bounded timeout, limited transient retries, deduplication, and context-keyed caching.
- Deterministic template fallback when API keys are absent or external providers fail.
- Explicit source tagging (`ai_generated` vs `fallback_template` vs `ai_inferred`).
- AI never executes SQL, never performs critical financial math, and never invents verified customer research.
