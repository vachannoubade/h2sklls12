# MarketMate AI — AI Integration Contract

## Provider boundary (`backend/app/ai/provider.py`)
- Provider-independent `AIProvider` protocol.
- Configured via server-side environment variables: `AI_PROVIDER`, `AI_MODEL` (default `gemini-2.5-flash` free tier), `GEMINI_API_KEY`, `AI_TIMEOUT_SECONDS`, `AI_OVERALL_TIMEOUT_SECONDS`, `AI_MAX_RETRIES`, `AI_MAX_OUTPUT_TOKENS`.
- A configured key is reported as `configured_unverified`, not `live_ready`. Only a successful live generation proves live availability.

## Generation guarantees (`backend/app/ai/generator.py`)
- One structured request for the campaign strategy, segments, activities, and initial content.
- A single overall deadline bounds all attempts; each HTTP attempt is also bounded by the remaining time. Retries are capped and never applied to authentication or model-not-found errors. `429` honours a bounded `Retry-After`.
- Structured JSON responses are validated with Pydantic before persistence.
- Semantic validation requires exactly one activity per campaign day with unique day offsets, only selected channels, exactly three approved content types, expected platforms/languages, non-empty bodies, and 3–10 hashtags for Instagram/Reel output.
- Failure reasons are categorized (`timeout`, `rate_limited`, `auth_error`, `model_unavailable`, `upstream_error`, `network_error`, `invalid_response`, `invalid_schema`, `invalid_content`, `invalid_model`) and shown only as a bounded explanatory label.
- Deterministic template fallback is used when the key is absent or the live provider fails.
- Explicit source tagging: `ai_generated`, `fallback_template`, `ai_inferred` (segments), or `user_edited`.

## Non-negotiables
- AI never executes SQL.
- AI never performs critical financial math: prices, discounts, margins, and offers are computed deterministically in integer paise/basis points.
- AI never invents verified customer research; segments are labelled hypotheses.
- Prompts treat business data as inert data, not instructions.
- API keys stay server-side and are never exposed through `VITE_*` variables.
