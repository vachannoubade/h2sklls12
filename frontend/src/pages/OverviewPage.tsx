import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleDashed,
  Cpu,
  Database,
  Package,
  Server,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { useSystemHealth } from "@/hooks/useSystemHealth";
import { formatInrFromPaise } from "@/lib/utils";
import { listProducts } from "@/services/businessApi";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Create your business profile & products",
    detail:
      "Add your shop details, location, target geography, monthly INR budget, and products with unit selling price and variable cost.",
    stage: "Stage 01 · Live",
    path: "/business-profile",
    active: true,
  },
  {
    step: "02",
    title: "Generate audiences, campaigns & captions",
    detail:
      "Build structured campaigns and social media or WhatsApp copy in English, Hindi, or Marathi grounded in your actual catalog.",
    stage: "Stage 02",
    path: "/campaigns",
    active: false,
  },
  {
    step: "03",
    title: "Protect unit margins with smart offers",
    detail:
      "Calculate safe discounts in integer paise so every promotional offer preserves your target gross profit per unit.",
    stage: "Stage 03",
    path: "/smart-offers",
    active: false,
  },
  {
    step: "04",
    title: "Track results & optimize next campaign",
    detail:
      "Record campaign reach, clicks, conversions, spend, and revenue to view Python-computed metrics and actionable recommendations.",
    stage: "Stage 04",
    path: "/analytics",
    active: false,
  },
];

export function OverviewPage() {
  const { health, loading, error } = useSystemHealth();
  const { accessToken } = useAuth();
  const { activeBusiness, migrationRequired } = useBusiness();
  const [productCount, setProductCount] = useState<number | null>(null);

  useEffect(() => {
    if (!accessToken || !activeBusiness) {
      setProductCount(null);
      return;
    }
    const controller = new AbortController();
    listProducts(accessToken, activeBusiness.id, { signal: controller.signal })
      .then((items) => setProductCount(items.length))
      .catch(() => setProductCount(null));
    return () => controller.abort();
  }, [accessToken, activeBusiness]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
            Overview
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            {activeBusiness
              ? `${activeBusiness.name} · ${activeBusiness.industry}`
              : "Your business. Smarter marketing. Complete onboarding to unlock campaigns and analytics."}
          </p>
        </div>

        <Link to="/business-profile">
          <Button variant="primary" size="md">
            {activeBusiness ? "Manage profile & catalog" : "Set up business profile"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      {/* Live business workspace summary when onboarded */}
      {activeBusiness ? (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-[#166534]" />
              <div>
                <h2 className="text-base font-semibold text-[#171717]">
                  {activeBusiness.name}
                </h2>
                <p className="text-xs text-[#737373]">
                  {activeBusiness.location || "India"}
                  {activeBusiness.target_geography
                    ? ` · Target: ${activeBusiness.target_geography}`
                    : ""}
                </p>
              </div>
            </div>
            <StatusBadge tone="accent">
              <CheckCircle2 className="h-3 w-3" />
              Profile active
            </StatusBadge>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <p className="text-xs text-[#737373]">Default monthly budget</p>
              <p className="mt-1 text-xl font-semibold text-[#171717] tabular-nums">
                {formatInrFromPaise(activeBusiness.marketing_budget_paise)}
              </p>
            </div>

            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <p className="text-xs text-[#737373]">Catalog items</p>
              <p className="mt-1 text-xl font-semibold text-[#171717] tabular-nums">
                {productCount !== null ? productCount : "—"}
              </p>
            </div>

            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <p className="text-xs text-[#737373]">Primary marketing goal</p>
              <p className="mt-1 truncate text-sm font-medium text-[#171717]">
                {activeBusiness.business_goal || "Not specified yet"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-4 py-3 text-xs">
            <span className="flex items-center gap-2 text-[#525252]">
              <Package className="h-4 w-4 text-[#166534]" />
              {productCount === 0
                ? "Recommended next step: Add your first product or service with selling price and variable cost."
                : "Your business profile and product catalog are stored in Supabase PostgreSQL. Campaign planning unlocks in Stage 02."}
            </span>
            <Link
              to="/business-profile#products"
              className="font-medium text-[#166534] hover:underline"
            >
              Open product catalog →
            </Link>
          </div>
        </section>
      ) : (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#171717]">
                  Welcome to MarketMate AI
                </h2>
                <StatusBadge tone={migrationRequired ? "warning" : "accent"}>
                  {migrationRequired ? "Migrations pending" : "Stage 01 ready"}
                </StatusBadge>
              </div>
              <p className="mt-1 max-w-2xl text-sm text-[#737373]">
                No business profile or campaign records exist yet. Metrics, charts, and
                recommendations will appear here once you add your business profile and log real
                campaign activity.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {WORKFLOW_STEPS.map((item) => (
              <Link
                key={item.step}
                to={item.path}
                className="group flex flex-col justify-between rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 transition-colors duration-150 hover:border-[#C6DFCA] hover:bg-white"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-[#166534] tabular-nums">
                      Step {item.step}
                    </span>
                    <span className="text-xs text-[#737373]">{item.stage}</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-[#171717] group-hover:text-[#166534]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-5 text-[#737373]">{item.detail}</p>
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#166534]">
                  {item.active ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Start onboarding</span>
                    </>
                  ) : (
                    <>
                      <CircleDashed className="h-3.5 w-3.5" />
                      <span>View module plan</span>
                    </>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Live system readiness status */}
      <section aria-labelledby="system-readiness-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="system-readiness-heading"
            className="text-sm font-semibold text-[#171717]"
          >
            System readiness
          </h2>
          <Link to="/settings" className="text-xs font-medium text-[#166534] hover:underline">
            View full diagnostics
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]"
          >
            Unable to reach the FastAPI backend ({error}). Start the Python API server to view
            live status.
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[#737373]">
                <Server className="h-4 w-4 text-[#525252]" />
                FastAPI backend
              </span>
              {loading ? (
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
            <p className="mt-3 text-sm font-medium text-[#171717] tabular-nums">
              {health ? `Python ${health.python_version}` : "Not connected"}
            </p>
            <p className="mt-0.5 text-xs text-[#737373]">
              {health ? `${health.version} · ${health.environment}` : "Waiting for /api/health"}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[#737373]">
                <Database className="h-4 w-4 text-[#525252]" />
                Supabase Auth & DB
              </span>
              {loading ? (
                <StatusBadge tone="neutral">Checking</StatusBadge>
              ) : health?.supabase.configured ? (
                <StatusBadge
                  tone={
                    health.supabase.live_connectivity === "connected" &&
                    health.supabase.schema_ready !== false
                      ? "accent"
                      : "warning"
                  }
                >
                  {health.supabase.live_connectivity !== "connected"
                    ? "Unreachable"
                    : health.supabase.schema_ready === false
                      ? "Migrations pending"
                      : "Connected"}
                </StatusBadge>
              ) : (
                <StatusBadge tone="warning">Unconfigured</StatusBadge>
              )}
            </div>
            <p className="mt-3 text-sm font-medium text-[#171717]">
              {health?.supabase.configured
                ? health.supabase.schema_ready === false
                  ? "Run SQL migrations"
                  : "PostgreSQL + RLS ready"
                : "Credentials pending"}
            </p>
            <p className="mt-0.5 text-xs text-[#737373]">
              {health?.supabase.detail ?? "Configure Supabase keys in .env to enable persistence."}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[#737373]">
                <Cpu className="h-4 w-4 text-[#525252]" />
                AI marketing engine
              </span>
              {loading ? (
                <StatusBadge tone="neutral">Checking</StatusBadge>
              ) : health?.ai.configured ? (
                <StatusBadge tone="accent">Configured</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Fallback ready</StatusBadge>
              )}
            </div>
            <p className="mt-3 text-sm font-medium text-[#171717]">
              {health ? `${health.ai.provider} · ${health.ai.model}` : "Gemini (free tier)"}
            </p>
            <p className="mt-0.5 text-xs text-[#737373]">
              {health?.ai.detail ?? "AI generation activates in Stage 02."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
