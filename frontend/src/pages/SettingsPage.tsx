import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/AuthContext";
import { useSystemHealth } from "@/hooks/useSystemHealth";

export function SettingsPage() {
  const { health, loading, error } = useSystemHealth();
  const { isConfigured: supabaseFrontendReady, user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
          Settings & Product Brief
        </h1>
        <p className="mt-1 text-sm text-[#737373]">
          Live service diagnostics, security posture, and MarketMate AI business positioning.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]"
        >
          Could not load backend diagnostics: {error}
        </div>
      )}

      <section className="rounded-lg border border-[#E5E7EB] bg-white">
        <div className="border-b border-[#E5E7EB] px-5 py-4">
          <h2 className="text-base font-semibold text-[#171717]">Service diagnostics</h2>
          <p className="mt-0.5 text-xs text-[#737373]">
            Reported live by GET /api/health. Secret keys never leave the Python backend.
          </p>
        </div>

        <dl className="divide-y divide-[#E5E7EB] px-5 text-sm">
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Application readiness</dt>
            <dd className="flex flex-wrap items-center gap-2">
              {loading ? (
                <StatusBadge tone="neutral">Loading</StatusBadge>
              ) : health ? (
                <>
                  <StatusBadge
                    tone={
                      health.readiness === "ready"
                        ? "accent"
                        : health.readiness === "blocked"
                          ? "error"
                          : "warning"
                    }
                  >
                    {health.readiness.toUpperCase()}
                  </StatusBadge>
                  <span className="text-xs text-[#737373]">
                    API liveness: {health.status.toUpperCase()} · {health.version}
                  </span>
                </>
              ) : (
                <StatusBadge tone="error">Unreachable</StatusBadge>
              )}
            </dd>
          </div>

          {health && health.readiness !== "ready" && health.readiness_reasons.length > 0 && (
            <div className="py-3">
              <dt className="text-[#737373]">Readiness blockers</dt>
              <dd className="mt-1.5 space-y-1">
                {health.readiness_reasons.map((reason) => (
                  <p key={reason} className="text-xs text-[#92400E]">
                    {reason}
                  </p>
                ))}
              </dd>
            </div>
          )}

          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#595959]">Python runtime</dt>
            <dd className="font-mono text-xs text-[#171717] tabular-nums">
              {health?.python_version ? `Python ${health.python_version}` : "Redacted on public calls"}
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Supabase Auth & PostgREST</dt>
            <dd className="flex items-center gap-2">
              <StatusBadge
                tone={
                  health?.supabase.live_connectivity === "connected" ? "accent" : "warning"
                }
              >
                {health?.supabase.live_connectivity ?? "unconfigured"}
              </StatusBadge>
              <span className="text-xs text-[#737373]">
                ({health?.supabase.auth_verification_mode ?? "unconfigured"})
              </span>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">PostgreSQL RLS schema</dt>
            <dd className="flex flex-wrap items-center gap-2">
              {health?.supabase.schema_ready === true ? (
                <StatusBadge tone="accent">
                  Migrations applied{health.supabase.schema_version ? ` (v${health.supabase.schema_version})` : ""}
                </StatusBadge>
              ) : health?.supabase.schema_ready === false ? (
                <StatusBadge tone="warning">Pending SQL Editor run</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">
                  {health?.supabase.schema_status === "unverified"
                    ? "Unverified (probe rejected)"
                    : "Unknown"}
                </StatusBadge>
              )}
              {health?.supabase.authenticated_crud && (
                <span className="text-xs text-[#737373]">
                  Authenticated CRUD: {health.supabase.authenticated_crud}
                </span>
              )}
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Frontend Auth client</dt>
            <dd>
              <StatusBadge tone={supabaseFrontendReady ? "accent" : "warning"}>
                {supabaseFrontendReady ? "Configured" : "Unconfigured"}
              </StatusBadge>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">AI generation mode</dt>
            <dd className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#171717]">
                {health ? `${health.ai.provider} / ${health.ai.model}` : "—"}
              </span>
              <StatusBadge tone={health?.ai.configured ? "warning" : "neutral"}>
                {health?.ai.mode ?? "fallback_only"}
              </StatusBadge>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Signed-in account</dt>
            <dd className="text-xs text-[#171717]">{user ? user.email : "Not signed in"}</dd>
          </div>
        </dl>
      </section>

      {/* Compulsory Business Requirements Summary */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-5">
        <div className="border-b border-[#E5E7EB] pb-3">
          <h2 className="text-base font-semibold text-[#171717]">
            MarketMate AI — Business Model & Strategic Positioning
          </h2>
          <p className="text-xs text-[#737373]">
            Built for Indian small businesses lacking dedicated marketing teams or ₹25,000+/month
            agency retainers.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 text-xs leading-5">
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-1.5">
            <h3 className="font-semibold text-[#171717]">1. Target customers & SMB benefits</h3>
            <p className="text-[#525252]">
              Designed for Indian cafés, restaurants, clothing boutiques, salons, kirana/local
              retailers, and home-based businesses. Connects product unit costs directly to
              multilingual (English, Hindi, Marathi) WhatsApp & Instagram campaigns so discounts
              never silently destroy unit margins.
            </p>
          </div>

          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-1.5">
            <h3 className="font-semibold text-[#171717]">2. Proposed freemium revenue model</h3>
            <p className="text-[#525252]">
              <strong>Starter (₹0/month):</strong> 1 business profile, up to 10 products, Smart
              Offer profit calculator, deterministic campaigns & analytics.<br />
              <strong>Growth Proposal (₹499/month):</strong> Unlimited AI multilingual campaigns,
              multi-outlet workspaces, and CSV exports.
            </p>
          </div>

          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-1.5">
            <h3 className="font-semibold text-[#171717]">3. Competitor comparison</h3>
            <p className="text-[#525252]">
              <strong>vs Generic Chatbots:</strong> Persistent catalog memory + exact integer-paise
              margin protection instead of hallucinated discount math.<br />
              <strong>vs Agencies / Global Social Suites:</strong> Instant ₹0–₹499 self-serve loop
              tailored to Indian WhatsApp + Instagram workflows without complex ad-manager jargon.
            </p>
          </div>

          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-1.5">
            <h3 className="font-semibold text-[#171717]">4. Multi-tenant scalability</h3>
            <p className="text-[#525252]">
              Stateless Python FastAPI backend + Supabase PostgreSQL Row Level Security (`owner_id =
              auth.uid()`) isolates thousands of SMB workspaces horizontally, while single-call
              structured AI requests + deterministic fallbacks keep inference costs predictable.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
