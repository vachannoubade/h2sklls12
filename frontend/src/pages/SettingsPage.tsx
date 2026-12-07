import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/AuthContext";
import { useSystemHealth } from "@/hooks/useSystemHealth";

export function SettingsPage() {
  const { health, loading, error } = useSystemHealth();
  const { isConfigured: supabaseFrontendReady, user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Settings</h1>
        <p className="mt-1 text-sm text-[#737373]">
          Environment status, authentication configuration, and local diagnostics.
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
            Reported live by GET /api/health. Secret keys are never exposed to the browser.
          </p>
        </div>

        <dl className="divide-y divide-[#E5E7EB] px-5 text-sm">
          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Backend API status</dt>
            <dd className="font-medium text-[#171717]">
              {loading ? (
                <StatusBadge tone="neutral">Loading</StatusBadge>
              ) : health ? (
                <StatusBadge tone={health.status === "ok" ? "accent" : "warning"}>
                  {health.status.toUpperCase()} · {health.version}
                </StatusBadge>
              ) : (
                <StatusBadge tone="error">Unreachable</StatusBadge>
              )}
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Python runtime</dt>
            <dd className="font-mono text-xs text-[#171717] tabular-nums">
              {health ? `Python ${health.python_version}` : "—"}
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Supabase backend connection</dt>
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

          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">PostgreSQL RLS schema</dt>
            <dd>
              {health?.supabase.schema_ready === true ? (
                <StatusBadge tone="accent">Migrations applied</StatusBadge>
              ) : health?.supabase.schema_ready === false ? (
                <StatusBadge tone="warning">Pending SQL Editor run</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Unknown</StatusBadge>
              )}
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Supabase frontend auth client</dt>
            <dd>
              <StatusBadge tone={supabaseFrontendReady ? "accent" : "warning"}>
                {supabaseFrontendReady ? "Configured" : "Unconfigured"}
              </StatusBadge>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">AI provider</dt>
            <dd className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#171717]">
                {health ? `${health.ai.provider} / ${health.ai.model}` : "—"}
              </span>
              <StatusBadge tone={health?.ai.configured ? "accent" : "neutral"}>
                {health?.ai.mode ?? "fallback_only"}
              </StatusBadge>
            </dd>
          </div>

          <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-[#737373]">Current session</dt>
            <dd className="text-xs text-[#171717]">
              {user ? user.email : "Not signed in"}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
