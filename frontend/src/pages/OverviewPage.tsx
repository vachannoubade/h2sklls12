import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Info,
  Plus,
  RefreshCw,
  Server,
} from "lucide-react";
import { AccessibleChartTable } from "@/components/AccessibleChartTable";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { useSystemHealth } from "@/hooks/useSystemHealth";
import { formatInrFromPaise } from "@/lib/utils";
import {
  fetchAnalyticsDashboard,
  listCampaigns,
  seedSampleCafeWorkspace,
} from "@/services/marketingApi";
import type { AnalyticsDashboardResponse, CampaignRecord } from "@/types/api";

export function OverviewPage() {
  const { health, loading: healthLoading, error: healthError } = useSystemHealth();
  const { accessToken } = useAuth();
  const {
    activeBusiness,
    migrationRequired,
    refreshBusinesses,
    selectBusiness,
  } = useBusiness();

  const [dashboard, setDashboard] = useState<AnalyticsDashboardResponse | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [loadingDash, setLoadingDash] = useState(false);

  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken || !activeBusiness) {
      setDashboard(null);
      setCampaigns([]);
      return;
    }
    const controller = new AbortController();
    setLoadingDash(true);
    Promise.all([
      fetchAnalyticsDashboard(accessToken, activeBusiness.id, undefined, true, controller.signal),
      listCampaigns(accessToken, activeBusiness.id, controller.signal),
    ])
      .then(([dashData, campData]) => {
        setDashboard(dashData);
        setCampaigns(campData);
        setLoadingDash(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadingDash(false);
      });
    return () => controller.abort();
  }, [accessToken, activeBusiness]);

  const handleSeedDemo = async () => {
    if (!accessToken || seedingDemo) return;
    setSeedingDemo(true);
    setDemoError(null);
    try {
      const res = await seedSampleCafeWorkspace(accessToken);
      await refreshBusinesses();
      selectBusiness(res.business_id);
      setConfirmDemoOpen(false);
      setSeedingDemo(false);
    } catch (err: unknown) {
      setSeedingDemo(false);
      setDemoError(err instanceof Error ? err.message : "Could not create sample workspace.");
    }
  };

  const summary = dashboard?.summary;
  const topRecommendation = dashboard?.recommendations?.[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Overview</h1>
          <p className="mt-1 text-sm text-[#737373]">
            {activeBusiness
              ? `${activeBusiness.name} · ${activeBusiness.industry} (${activeBusiness.location || "India"})`
              : "Your business. Smarter marketing. Create your business profile to begin."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!migrationRequired && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setConfirmDemoOpen((v) => !v)}
            >
              Load sample café demo
            </Button>
          )}
          <Link to={activeBusiness ? "/campaigns" : "/business-profile"}>
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" />
              {activeBusiness ? "Create campaign" : "Set up business profile"}
            </Button>
          </Link>
        </div>
      </div>

      {/* Explicit confirmation dialog for labelled sample café workspace */}
      {confirmDemoOpen && (
        <section className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-4 text-xs text-[#92400E] space-y-3">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                Create explicitly labelled sample workspace ("Monsoon Brew Café (Sample Demo)")?
              </p>
              <p className="mt-1 leading-5">
                This adds a separate demo workspace containing Cold Coffee (₹120 price, ₹45 cost), a
                7-day ₹2,000 campaign, a 10% profit-safe offer, and 14 records marked{" "}
                <code className="font-mono">data_source="demo"</code>. Your existing workspaces and
                records will not be modified.
              </p>
            </div>
          </div>
          {demoError && <p className="font-medium text-[#991B1B]">{demoError}</p>}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDemoOpen(false)}
              disabled={seedingDemo}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSeedDemo()}
              disabled={seedingDemo}
            >
              {seedingDemo ? "Creating sample workspace..." : "Confirm & create sample workspace"}
            </Button>
          </div>
        </section>
      )}

      {migrationRequired && (
        <section
          role="alert"
          className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-5 text-[#92400E]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-2 text-sm">
              <h2 className="font-semibold">Action required: Run Supabase SQL migrations</h2>
              <p className="text-xs leading-5">
                Open the Supabase SQL Editor for project{" "}
                <code className="font-mono font-semibold">kqfcinsdtruxbtnyepwf</code> and execute{" "}
                <code className="font-mono">supabase/migrations/0001_initial_schema.sql</code>{" "}
                followed by{" "}
                <code className="font-mono">supabase/migrations/0002_rls_and_grants.sql</code>{" "}
                followed by{" "}
                <code className="font-mono">supabase/migrations/0003_atomic_campaign_bundle.sql</code>,
                and{" "}
                <code className="font-mono">supabase/migrations/0004_live_marketing_tracking.sql</code>{" "}
                (or run <code className="font-mono">supabase/apply_all_migrations.sql</code>).
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void refreshBusinesses()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry database connection
              </Button>
            </div>
          </div>
        </section>
      )}

      {activeBusiness ? (
        <>
          {summary && summary.demo_record_count > 0 && (
            <div className="flex items-center gap-2 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-3.5 py-2 text-xs text-[#92400E]">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                Viewing workspace with <strong>{summary.demo_record_count}</strong> explicitly
                labelled <code className="font-mono">demo</code> sample performance records.
              </span>
            </div>
          )}

          {/* Primary KPI Row */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs text-[#737373]">Attributed revenue</p>
              <p className="mt-1 text-2xl font-semibold text-[#171717] tabular-nums">
                {summary
                  ? formatInrFromPaise(summary.total_attributed_revenue_paise)
                  : loadingDash
                    ? "..."
                    : "₹0.00"}
              </p>
              <p className="mt-1 text-xs text-[#737373] tabular-nums">
                Recorded spend:{" "}
                {summary ? formatInrFromPaise(summary.total_spend_paise) : "₹0.00"}
              </p>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs text-[#737373]">Recorded conversions</p>
              <p className="mt-1 text-2xl font-semibold text-[#171717] tabular-nums">
                {summary ? summary.total_conversions.toLocaleString("en-IN") : "0"}
              </p>
              <p className="mt-1 text-xs text-[#737373] tabular-nums">
                {summary?.cost_per_conversion_paise !== null &&
                summary?.cost_per_conversion_paise !== undefined
                  ? `Cost / conv: ${formatInrFromPaise(summary.cost_per_conversion_paise)}`
                  : "No paid conversions yet"}
              </p>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs text-[#737373]">Cumulative recorded reach</p>
              <p className="mt-1 text-2xl font-semibold text-[#171717] tabular-nums">
                {summary ? summary.total_recorded_reach.toLocaleString("en-IN") : "0"}
              </p>
              <p className="mt-1 text-xs text-[#737373] tabular-nums">
                {dashboard
                  ? `${dashboard.active_products_count} active products · ${dashboard.active_campaigns_count}/${dashboard.saved_campaigns_count} active campaigns`
                  : "Workspace ready"}
              </p>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs text-[#737373]">Return on ad spend (ROAS)</p>
              <p className="mt-1 text-2xl font-semibold text-[#166534] tabular-nums">
                {summary?.roas !== null && summary?.roas !== undefined
                  ? `${summary.roas.toFixed(2)}x`
                  : "Unavailable"}
              </p>
              <p className="mt-1 text-xs text-[#737373]">
                {summary?.roas !== null && summary?.roas !== undefined
                  ? "Revenue ÷ ad expenditure"
                  : "Requires positive ad spend"}
              </p>
            </div>
          </section>

          {/* Strongest Actionable Recommendation */}
          <section className="rounded-lg border border-[#C6DFCA] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#171717]">Recommended next action</h2>
                <StatusBadge tone="accent">
                  {topRecommendation ? "Evidence-backed" : "Onboarding guide"}
                </StatusBadge>
              </div>
              <Link to="/analytics" className="text-xs font-medium text-[#166534] hover:underline">
                Open full analytics →
              </Link>
            </div>

            {dashboard && dashboard.active_products_count === 0 ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#525252]">
                <span>
                  Add your first product with selling price and variable cost so MarketMate can
                  generate campaigns and calculate profit-safe offers.
                </span>
                <Link to="/business-profile#products">
                  <Button variant="secondary" size="sm">
                    Add product
                  </Button>
                </Link>
              </div>
            ) : dashboard && dashboard.saved_campaigns_count === 0 ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#525252]">
                <span>
                  Your catalog is ready. Generate your first 7-day Instagram & WhatsApp campaign plan.
                </span>
                <Link to="/campaigns">
                  <Button variant="secondary" size="sm">
                    Plan campaign
                  </Button>
                </Link>
              </div>
            ) : topRecommendation ? (
              <div className="mt-2 space-y-1 text-xs">
                <p className="text-[#525252]">
                  <strong>Observed:</strong> {topRecommendation.observation}
                </p>
                <p className="font-medium text-[#166534]">
                  <strong>Suggested experiment:</strong> {topRecommendation.suggested_action}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#737373]">
                Record daily campaign outcomes in Analytics to unlock tailored optimization guidance.
              </p>
            )}
          </section>

          {/* Chart + Recent Campaigns */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#171717]">
                    Daily attributed revenue vs ad spend (INR)
                  </h2>
                  <p className="text-xs text-[#737373]">
                    Rendered from stored campaign performance records.
                  </p>
                </div>
              </div>

              {dashboard && dashboard.daily_series.length > 0 ? (
                <>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboard.daily_series}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#737373" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#737373" }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="spend_inr"
                        name="Spend (₹)"
                        fill="#A3A3A3"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="attributed_revenue_inr"
                        name="Revenue (₹)"
                        fill="#166534"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <AccessibleChartTable
                  caption="Daily attributed revenue and ad spend summary"
                  summaryText={`${dashboard.daily_series.length} day(s) recorded in scope.`}
                  rows={dashboard.daily_series}
                  columns={[
                    { header: "Date", render: (r) => r.date },
                    {
                      header: "Spend",
                      align: "right",
                      render: (r) => formatInrFromPaise(r.spend_paise),
                    },
                    {
                      header: "Revenue",
                      align: "right",
                      render: (r) => formatInrFromPaise(r.attributed_revenue_paise),
                    },
                    { header: "Conversions", align: "right", render: (r) => String(r.conversions) },
                  ]}
                />
                </>
              ) : (
                <div className="flex h-52 flex-col items-center justify-center rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FB] px-4 text-center text-xs text-[#737373]">
                  <p>No performance entries recorded yet.</p>
                  <Link
                    to="/analytics"
                    className="mt-2 font-medium text-[#166534] hover:underline"
                  >
                    Log daily results in Analytics →
                  </Link>
                </div>
              )}
            </section>

            <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#171717]">Recent campaigns</h2>
                <Link to="/campaigns" className="text-xs font-medium text-[#166534] hover:underline">
                  View all
                </Link>
              </div>

              {campaigns.length === 0 ? (
                <div className="flex h-52 flex-col items-center justify-center rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FB] px-4 text-center text-xs text-[#737373]">
                  <p>No campaigns saved yet.</p>
                  <Link to="/campaigns" className="mt-2 font-medium text-[#166534] hover:underline">
                    Create first campaign →
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] text-xs">
                  {campaigns.slice(0, 5).map((camp) => (
                    <div key={camp.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#171717]">{camp.name}</p>
                        <p className="text-[#737373] tabular-nums">
                          Budget: {formatInrFromPaise(camp.budget_paise)}
                        </p>
                      </div>
                      <StatusBadge tone={camp.status === "active" ? "accent" : "neutral"}>
                        {camp.status}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      ) : (
        /* Empty workspace onboarding state */
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#171717]">
              Welcome to MarketMate AI
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#737373]">
              Start by creating your business profile and adding your products with selling prices
              and variable costs—or load the explicitly labelled sample café workspace above to
              explore all 7 modules immediately.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <Link
              to="/business-profile"
              className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 hover:border-[#C6DFCA] hover:bg-white"
            >
              <p className="font-mono text-[#166534]">01 · Profile & Catalog</p>
              <p className="mt-1 font-semibold text-[#171717]">Business & unit costs</p>
              <p className="mt-0.5 text-[#737373]">Store INR prices & variable costs in paise.</p>
            </Link>
            <Link
              to="/campaigns"
              className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 hover:border-[#C6DFCA] hover:bg-white"
            >
              <p className="font-mono text-[#166534]">02 · Campaigns & Copy</p>
              <p className="mt-1 font-semibold text-[#171717]">7-day plan & EN/HI/MR posts</p>
              <p className="mt-0.5 text-[#737373]">Audiences, schedule, Instagram & WhatsApp.</p>
            </Link>
            <Link
              to="/smart-offers"
              className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 hover:border-[#C6DFCA] hover:bg-white"
            >
              <p className="font-mono text-[#166534]">03 · Smart Offers</p>
              <p className="mt-1 font-semibold text-[#171717]">Profit-protected discounts</p>
              <p className="mt-0.5 text-[#737373]">Never discount below your margin floor.</p>
            </Link>
            <Link
              to="/analytics"
              className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 hover:border-[#C6DFCA] hover:bg-white"
            >
              <p className="font-mono text-[#166534]">04 · Python Analytics</p>
              <p className="mt-1 font-semibold text-[#171717]">ROAS charts & next actions</p>
              <p className="mt-0.5 text-[#737373]">Closed-loop campaign optimization.</p>
            </Link>
          </div>

          <div>
            <Link to="/business-profile">
              <Button variant="primary" size="sm">
                Start business onboarding
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </section>
      )}

      {/* Compact System Readiness Footer */}
      <section aria-labelledby="system-readiness-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="system-readiness-heading" className="text-xs font-semibold uppercase tracking-[0.04em] text-[#737373]">
            System status
          </h2>
          <Link to="/settings" className="text-xs font-medium text-[#166534] hover:underline">
            Settings & business model
          </Link>
        </div>

        {healthError && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-2.5 text-xs text-[#991B1B]">
            API unreachable: {healthError}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-3">
          <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[#171717]">
              <Server className="h-4 w-4 text-[#525252]" aria-hidden="true" />
              FastAPI ({health?.python_version ? `Python ${health.python_version}` : "API"})
            </span>
            {healthLoading ? (
              <StatusBadge tone="neutral">Checking</StatusBadge>
            ) : health ? (
              <StatusBadge tone="accent">
                <CheckCircle2 className="h-3 w-3" />
                Online
              </StatusBadge>
            ) : (
              <StatusBadge tone="error">Offline</StatusBadge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[#171717]">
              <Database className="h-4 w-4 text-[#525252]" />
              Supabase PostgreSQL
            </span>
            <StatusBadge
              tone={
                health?.supabase.schema_ready === true
                  ? health.supabase.authenticated_crud === "verified"
                    ? "accent"
                    : "neutral"
                  : "warning"
              }
            >
              {!health
                ? "Unknown"
                : health.supabase.live_connectivity === "unconfigured"
                  ? "Not configured"
                  : health.supabase.live_connectivity === "invalid_credentials"
                    ? "Invalid key"
                    : health.supabase.live_connectivity === "unreachable"
                      ? "Unreachable"
                      : health.supabase.schema_ready === false
                        ? "Migrations pending"
                        : health.supabase.schema_ready === true
                          ? health.supabase.authenticated_crud === "verified"
                            ? "RLS verified"
                            : "Schema ready"
                          : "Schema unverified"}
            </StatusBadge>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[#171717]">
              <Cpu className="h-4 w-4 text-[#525252]" />
              {health ? `${health.ai.provider} (${health.ai.model})` : "AI Engine"}
            </span>
            <StatusBadge
              tone={
                health?.ai.mode === "live_verified"
                  ? "accent"
                  : health?.ai.configured
                    ? "warning"
                    : "neutral"
              }
            >
              {health?.ai.mode === "live_verified"
                ? "Live verified"
                : health?.ai.configured
                  ? "Configured (unverified)"
                  : "Deterministic fallback"}
            </StatusBadge>
          </div>
        </div>

        {health && health.readiness !== "ready" && (
          <p className="text-[11px] text-[#737373]">
            Integration readiness: <strong>{health.readiness}</strong>
            {health.readiness_reasons.length > 0
              ? ` — ${health.readiness_reasons.join(" ")}`
              : ""}
          </p>
        )}
      </section>
    </div>
  );
}
