import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Cpu, Info, Pencil, Save } from "lucide-react";
import { AccessibleChartTable } from "@/components/AccessibleChartTable";
import { LiveTrackingPanel } from "@/components/LiveTrackingPanel";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { WorkspaceGuardCard } from "@/components/WorkspaceGuardCard";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { formatInrFromPaise, paiseToInrInput, parseInrToPaise } from "@/lib/utils";
import { ApiRequestError } from "@/services/apiClient";
import { listProducts } from "@/services/businessApi";
import {
  createPerformanceEntry,
  fetchAnalyticsDashboard,
  fetchTrackingFunnelSummary,
  generateAiRecommendations,
  listCampaigns,
  saveCampaignRecommendations,
  updatePerformanceEntry,
} from "@/services/marketingApi";
import type {
  AnalyticsDashboardResponse,
  CampaignRecord,
  PerformanceRecord,
  ProductRecord,
  RecommendationItem,
  TrackingFunnelSummary,
} from "@/types/api";

function todayLocalIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function AnalyticsPage() {
  const { accessToken, notifySessionExpired } = useAuth();
  const { activeBusiness } = useBusiness();

  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [funnel, setFunnel] = useState<TrackingFunnelSummary | null>(null);
  const [liveAutoRefresh, setLiveAutoRefresh] = useState<boolean>(false);
  const [filterCampaignId, setFilterCampaignId] = useState<string>("");
  const [includeDemo, setIncludeDemo] = useState<boolean>(false);
  const [dashboard, setDashboard] = useState<AnalyticsDashboardResponse | null>(null);
  const [aiRecommendations, setAiRecommendations] = useState<RecommendationItem[] | null>(null);
  const [aiRecSourceDetail, setAiRecSourceDetail] = useState<string | null>(null);
  const [loadingAiRecs, setLoadingAiRecs] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Performance logging form — intentionally empty so example figures can never
  // be mistaken for or accidentally saved as real business records.
  const [editingRecord, setEditingRecord] = useState<PerformanceRecord | null>(null);
  const [formCampaignId, setFormCampaignId] = useState<string>("");
  const [recordDate, setRecordDate] = useState<string>(() => todayLocalIso());
  const [platform, setPlatform] = useState<string>("Instagram");
  const [reach, setReach] = useState<string>("");
  const [impressions, setImpressions] = useState<string>("");
  const [engagements, setEngagements] = useState<string>("");
  const [clicks, setClicks] = useState<string>("");
  const [conversions, setConversions] = useState<string>("");
  const [spendInr, setSpendInr] = useState<string>("");
  const [revenueInr, setRevenueInr] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [savingRecs, setSavingRecs] = useState(false);

  const resetMetricFields = () => {
    setReach("");
    setImpressions("");
    setEngagements("");
    setClicks("");
    setConversions("");
    setSpendInr("");
    setRevenueInr("");
  };

  const loadAnalytics = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !activeBusiness) return;
      setLoading(true);
      setError(null);
      try {
        const [camps, prods, dash, trk] = await Promise.all([
          listCampaigns(accessToken, activeBusiness.id, signal),
          listProducts(accessToken, activeBusiness.id, { signal }).catch(() => [] as ProductRecord[]),
          fetchAnalyticsDashboard(
            accessToken,
            activeBusiness.id,
            filterCampaignId || undefined,
            includeDemo,
            signal,
          ),
          fetchTrackingFunnelSummary(
            accessToken,
            activeBusiness.id,
            filterCampaignId || undefined,
            includeDemo,
            signal,
          ).catch(() => null),
        ]);
        setCampaigns(camps);
        setProducts(prods);
        setDashboard(dash);
        setFunnel(trk);
        setFormCampaignId((prev) => {
          if (prev && camps.some((c) => c.id === prev)) return prev;
          return camps[0]?.id ?? "";
        });
        setLoading(false);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError && err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setError(err instanceof Error ? err.message : "Unable to load analytics.");
      }
    },
    [accessToken, activeBusiness, filterCampaignId, includeDemo, notifySessionExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAnalytics(controller.signal);
    return () => controller.abort();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!liveAutoRefresh) return;
    const id = window.setInterval(() => {
      void loadAnalytics();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [liveAutoRefresh, loadAnalytics]);

  useEffect(() => {
    // Prevent a campaign id from a previous workspace leaking into this one.
    setFormCampaignId("");
    setEditingRecord(null);
    setAiRecommendations(null);
    setAiRecSourceDetail(null);
    resetMetricFields();
  }, [activeBusiness?.id]);

  if (!activeBusiness) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Analytics</h1>
        <WorkspaceGuardCard moduleName="Marketing performance analytics" />
      </div>
    );
  }

  const parseNonNegInt = (val: string): number | null => {
    const t = val.trim();
    if (!/^\d+$/.test(t)) return null;
    const n = Number.parseInt(t, 10);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  };

  const handleRecordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || !accessToken) return;
    setError(null);
    setNotice(null);

    if (!editingRecord && !formCampaignId) {
      setError("Select a campaign to log performance data.");
      return;
    }

    const reachNum = parseNonNegInt(reach);
    const impNum = impressions.trim() === "" ? null : parseNonNegInt(impressions);
    const engNum = parseNonNegInt(engagements);
    const clickNum = parseNonNegInt(clicks);
    const convNum = parseNonNegInt(conversions);
    const spendPaise = parseInrToPaise(spendInr);
    const revPaise = parseInrToPaise(revenueInr);

    if (
      reachNum === null ||
      (impressions.trim() !== "" && impNum === null) ||
      engNum === null ||
      clickNum === null ||
      convNum === null ||
      spendPaise === null ||
      revPaise === null
    ) {
      setError("Enter valid non-negative whole numbers for counts and valid INR amounts.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingRecord) {
        await updatePerformanceEntry(accessToken, editingRecord.id, {
          reach: reachNum,
          impressions: impNum,
          engagements: engNum,
          clicks: clickNum,
          conversions: convNum,
          spend_paise: spendPaise,
          attributed_revenue_paise: revPaise,
        });
        setEditingRecord(null);
        setNotice("Updated existing daily performance record.");
      } else {
        await createPerformanceEntry(accessToken, {
          campaign_id: formCampaignId,
          record_date: recordDate,
          platform,
          reach: reachNum,
          impressions: impNum,
          engagements: engNum,
          clicks: clickNum,
          conversions: convNum,
          spend_paise: spendPaise,
          attributed_revenue_paise: revPaise,
          data_source: "manual",
        });
        setNotice("Recorded campaign performance entry and refreshed Python metrics.");
      }
      setEditingRecord(null);
      resetMetricFields();
      setRecordDate(todayLocalIso());
      setSubmitting(false);
      await loadAnalytics();
    } catch (err: unknown) {
      setSubmitting(false);
      if (err instanceof ApiRequestError && err.code === "DUPLICATE_RECORD") {
        setError(
          "A record already exists for this campaign, date, and platform. Use the Edit button in the table below to update it.",
        );
        return;
      }
      setError(err instanceof Error ? err.message : "Could not save performance record.");
    }
  };

  const startEditRow = (rec: PerformanceRecord) => {
    setEditingRecord(rec);
    setFormCampaignId(rec.campaign_id);
    setRecordDate(rec.date);
    setPlatform(rec.platform);
    setReach(String(rec.reach));
    setImpressions(rec.impressions !== null ? String(rec.impressions) : "");
    setEngagements(String(rec.engagements));
    setClicks(String(rec.clicks));
    setConversions(String(rec.conversions));
    setSpendInr(paiseToInrInput(rec.spend_paise));
    setRevenueInr(paiseToInrInput(rec.attributed_revenue_paise));
  };

  const handlePersistRecs = async () => {
    // A recommendation snapshot is always scoped to one explicit campaign.
    // Never silently persist against campaigns[0].
    const targetCamp = filterCampaignId;
    if (!accessToken || !targetCamp || savingRecs) {
      if (!targetCamp) {
        setError("Select a specific campaign scope before saving a recommendation snapshot.");
      }
      return;
    }
    setSavingRecs(true);
    setError(null);
    try {
      await saveCampaignRecommendations(accessToken, targetCamp, includeDemo);
      setNotice(
        includeDemo
          ? "Saved recommendation snapshot including labelled demo records."
          : "Saved recommendation snapshot from genuine performance records only.",
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save recommendation snapshot.");
    } finally {
      setSavingRecs(false);
    }
  };

  const handleGenerateAiRecs = async () => {
    if (!accessToken || !activeBusiness || loadingAiRecs) return;
    setLoadingAiRecs(true);
    setError(null);
    try {
      const res = await generateAiRecommendations(
        accessToken,
        activeBusiness.id,
        filterCampaignId || undefined,
        includeDemo,
      );
      setAiRecommendations(res.recommendations);
      setAiRecSourceDetail(res.source_detail);
      setNotice(`Generated evidence-based recommendations (${res.source_detail}).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not generate AI recommendations.");
    } finally {
      setLoadingAiRecs(false);
    }
  };

  const summary = dashboard?.summary;
  const activeRecommendations = aiRecommendations ?? dashboard?.recommendations ?? [];
  const campaignMap = Object.fromEntries(campaigns.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Analytics</h1>
          <p className="mt-1 text-sm text-[#737373]">
            Python-calculated performance metrics, interactive Recharts comparisons, and improvement
            intelligence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="ana-filter" className="text-xs font-medium text-[#737373]">
              Scope:
            </label>
            <select
              id="ana-filter"
              value={filterCampaignId}
              onChange={(e) => setFilterCampaignId(e.target.value)}
              className="flex h-9 rounded-md border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#171717]"
            >
              <option value="">All workspace campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <label
            htmlFor="ana-demo"
            className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#525252]"
          >
            <input
              id="ana-demo"
              type="checkbox"
              checked={includeDemo}
              onChange={(e) => setIncludeDemo(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#166534]"
            />
            Include labelled demo data
          </label>
        </div>
      </div>

      {summary && (summary.demo_record_count > 0 || summary.excluded_demo_count > 0) && (
        <div className="flex items-center gap-2 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-xs text-[#92400E]">
          <Info className="h-4 w-4 shrink-0" />
          <span>
            {summary.demo_record_count > 0 ? (
              <>
                Includes <strong>{summary.demo_record_count}</strong> explicitly labelled{" "}
                <code className="font-mono">demo</code> sample performance records in these KPIs.
              </>
            ) : (
              <>
                <strong>{summary.excluded_demo_count}</strong> explicitly labelled{" "}
                <code className="font-mono">demo</code> sample records are excluded from these KPIs.
                Tick “Include labelled demo data” to inspect them.
              </>
            )}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-4 py-3 text-xs text-[#166534]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Metrics Grid */}
      {summary && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <p className="text-xs text-[#737373]">Attributed revenue</p>
            <p className="mt-1 text-2xl font-semibold text-[#171717] tabular-nums">
              {formatInrFromPaise(summary.total_attributed_revenue_paise)}
            </p>
            <p className="mt-1 text-xs text-[#737373] tabular-nums">
              Ad spend: {formatInrFromPaise(summary.total_spend_paise)}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <p className="text-xs text-[#737373]">Return on ad spend (ROAS)</p>
            <p className="mt-1 text-2xl font-semibold text-[#166534] tabular-nums">
              {summary.roas !== null ? `${summary.roas.toFixed(2)}x` : "Unavailable"}
            </p>
            <p className="mt-1 text-xs text-[#737373] tabular-nums">
              {summary.cost_per_conversion_paise !== null
                ? `Cost / conv: ${formatInrFromPaise(summary.cost_per_conversion_paise)}`
                : "Cost / conv: Unavailable"}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <p className="text-xs text-[#737373]">Conversions & CVR</p>
            <p className="mt-1 text-2xl font-semibold text-[#171717] tabular-nums">
              {summary.total_conversions.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-xs text-[#737373] tabular-nums">
              {summary.conversion_rate_pct !== null
                ? `${summary.conversion_rate_pct.toFixed(2)}% of ${summary.total_clicks} clicks`
                : "CVR unavailable (0 clicks)"}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <p className="text-xs text-[#737373]">Recorded reach (cumulative)</p>
            <p className="mt-1 text-2xl font-semibold text-[#171717] tabular-nums">
              {summary.total_recorded_reach.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-xs text-[#737373] tabular-nums">
              Eng rate:{" "}
              {summary.engagement_rate_pct !== null
                ? `${summary.engagement_rate_pct.toFixed(2)}%`
                : "—"}{" "}
              · CTR:{" "}
              {summary.ctr_pct !== null ? `${summary.ctr_pct.toFixed(2)}%` : "N/A"}
            </p>
            <p className="mt-1 text-[11px] text-[#737373] tabular-nums">
              {summary.ctr_coverage === "partial"
                ? `CTR uses ${summary.impressions_record_count}/${summary.record_count} records that logged impressions.`
                : summary.ctr_coverage === "unavailable"
                  ? "No impressions logged, so CTR is unavailable."
                  : "CTR uses impressions from every record in scope."}
            </p>
          </div>
        </section>
      )}

      {/* Interactive Recharts Graphs */}
      {dashboard && dashboard.daily_series.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-[#171717]">
                Daily campaign performance (Clicks & conversions)
              </h2>
              <p className="text-xs text-[#737373]">
                Chronological trend from recorded daily outcomes.
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dashboard.daily_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#595959" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#595959" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="clicks"
                    name="Clicks"
                    stroke="#525252"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="conversions"
                    name="Conversions"
                    stroke="#166534"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <AccessibleChartTable
              caption="Daily clicks and conversions table"
              summaryText={`${dashboard.daily_series.length} day(s) of clicks and conversions.`}
              rows={dashboard.daily_series}
              columns={[
                { header: "Date", render: (r) => r.date },
                { header: "Clicks", align: "right", render: (r) => String(r.clicks) },
                { header: "Conversions", align: "right", render: (r) => String(r.conversions) },
              ]}
            />
          </section>

          <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-[#171717]">
                Revenue vs advertising expenditure by platform (INR)
              </h2>
              <p className="text-xs text-[#595959]">
                Direct comparison of attributed revenue against recorded ad spend.
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard.platform_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="platform" tick={{ fontSize: 11, fill: "#595959" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#595959" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="spend_inr"
                    name="Ad Spend (₹)"
                    fill="#737373"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="attributed_revenue_inr"
                    name="Attributed Revenue (₹)"
                    fill="#166534"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <AccessibleChartTable
              caption="Platform spend versus attributed revenue table"
              summaryText={`${dashboard.platform_series.length} platform(s) compared in INR.`}
              rows={dashboard.platform_series}
              columns={[
                { header: "Platform", render: (r) => r.platform },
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
                {
                  header: "ROAS",
                  align: "right",
                  render: (r) => (r.roas !== null ? `${r.roas.toFixed(2)}x` : "N/A"),
                },
              ]}
            />
          </section>

          <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3 lg:col-span-2">
            <div>
              <h2 className="text-sm font-semibold text-[#171717]">
                Platform engagement & conversion comparison
              </h2>
              <p className="text-xs text-[#595959]">
                Clicks and conversions grouped by marketing channel.
              </p>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard.platform_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="platform" tick={{ fontSize: 11, fill: "#595959" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#595959" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="clicks"
                    name="Clicks"
                    fill="#737373"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="conversions"
                    name="Conversions"
                    fill="#166534"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <AccessibleChartTable
              caption="Platform engagement and conversion comparison table"
              summaryText={`Channel clicks and confirmed conversions across ${dashboard.platform_series.length} channel(s).`}
              rows={dashboard.platform_series}
              columns={[
                { header: "Platform", render: (r) => r.platform },
                { header: "Reach", align: "right", render: (r) => String(r.reach) },
                { header: "Engagements", align: "right", render: (r) => String(r.engagements) },
                { header: "Clicks", align: "right", render: (r) => String(r.clicks) },
                { header: "Conversions", align: "right", render: (r) => String(r.conversions) },
              ]}
            />
          </section>
        </div>
      ) : (
        !loading && (
          <section className="rounded-lg border border-dashed border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#737373]">
            {summary && summary.excluded_demo_count > 0 && summary.record_count === 0
              ? `${summary.excluded_demo_count} labelled demo record(s) are excluded from this view. Tick “Include labelled demo data” to inspect them, or log genuine daily campaign numbers below.`
              : "No performance data recorded yet. Log daily campaign numbers below to render interactive line and bar charts."}
          </section>
        )
      )}

      {/* First-Party Live Tracking Links, QR Codes & Confirmed Redemptions */}
      {accessToken && (
        <LiveTrackingPanel
          accessToken={accessToken}
          businessId={activeBusiness.id}
          campaigns={campaigns}
          products={products}
          funnel={funnel}
          liveAutoRefresh={liveAutoRefresh}
          onToggleAutoRefresh={setLiveAutoRefresh}
          onRefresh={() => loadAnalytics()}
        />
      )}

      {/* Campaign Improvement Intelligence */}
      {dashboard && activeRecommendations.length > 0 && (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#171717]">
                Campaign improvement intelligence
              </h2>
              <p className="text-xs text-[#595959]">
                Observed performance facts separated clearly from suggested next-campaign
                experiments.{aiRecSourceDetail ? ` Source: ${aiRecSourceDetail}.` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {dashboard.summary.record_count > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loadingAiRecs}
                  onClick={() => void handleGenerateAiRecs()}
                >
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  {loadingAiRecs ? "Analyzing metrics..." : "Gemini AI analysis"}
                </Button>
              )}
              {campaigns.length > 0 && dashboard.summary.record_count > 0 && (
                filterCampaignId ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingRecs}
                    onClick={() => void handlePersistRecs()}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingRecs ? "Saving..." : "Save snapshot"}
                  </Button>
                ) : (
                  <span className="text-[11px] text-[#595959]">
                    Select a single campaign scope to save a snapshot.
                  </span>
                )
              )}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {activeRecommendations.map((rec, idx) => (
              <article
                key={idx}
                className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge
                    tone={
                      rec.priority === "high"
                        ? "warning"
                        : rec.priority === "medium"
                          ? "accent"
                          : "neutral"
                    }
                  >
                    {rec.priority === "high"
                      ? "High-impact action"
                      : rec.priority === "medium"
                        ? "Optimization experiment"
                        : "Data note"}
                  </StatusBadge>
                  <StatusBadge tone="neutral">
                    {rec.generation_source === "ai_generated" ? "Live AI" : "Deterministic rule"}
                  </StatusBadge>
                </div>
                <p className="text-[#171717]">
                  <strong>Observed: </strong>
                  {rec.observation}
                </p>
                <p className="text-[#166534]">
                  <strong>Suggested experiment: </strong>
                  {rec.suggested_action}
                </p>
                <p className="text-[#525252]">
                  <strong>Rationale: </strong>
                  {rec.rationale}
                </p>
                {rec.success_metric && (
                  <p className="text-[#171717]">
                    <strong>Success metric: </strong>
                    {rec.success_metric}
                  </p>
                )}
                <p className="text-[11px] text-[#595959]">Note: {rec.limitations}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Manual Performance Input Form */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
        <div className="border-b border-[#E5E7EB] pb-3">
          <h2 className="text-base font-semibold text-[#171717]">
            {editingRecord
              ? `Correct record (${editingRecord.date} · ${editingRecord.platform})`
              : "Record daily campaign performance"}
          </h2>
          <p className="text-xs text-[#737373]">
            Enter actual figures from your Instagram Insights, WhatsApp order log, or shop register.
            Figures are manually recorded—never claimed as automated social API sync.
          </p>
        </div>

        {campaigns.length === 0 ? (
          <p className="text-xs text-[#737373]">
            Create a campaign in{" "}
            <Link to="/campaigns" className="font-medium text-[#166534] hover:underline">
              Campaigns
            </Link>{" "}
            first to log performance records.
          </p>
        ) : (
          <form onSubmit={handleRecordSubmit} className="space-y-4" noValidate>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="pr-camp" className="block text-xs font-medium text-[#171717]">
                  Campaign
                </label>
                <select
                  id="pr-camp"
                  value={formCampaignId}
                  disabled={Boolean(editingRecord)}
                  onChange={(e) => setFormCampaignId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717] disabled:bg-[#F8F9FB]"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="pr-date" className="block text-xs font-medium text-[#171717]">
                  Date
                </label>
                <Input
                  id="pr-date"
                  type="date"
                  disabled={Boolean(editingRecord)}
                  value={recordDate}
                  onChange={(e) => setRecordDate(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="pr-plat" className="block text-xs font-medium text-[#171717]">
                  Platform
                </label>
                <select
                  id="pr-plat"
                  value={platform}
                  disabled={Boolean(editingRecord)}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717] disabled:bg-[#F8F9FB]"
                >
                  <option value="Instagram">Instagram</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Facebook">Facebook</option>
                  <option value="Local Walk-in">Local Walk-in</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
              <div className="space-y-1">
                <label htmlFor="pr-reach" className="block text-xs font-medium text-[#171717]">
                  Reach
                </label>
                <Input id="pr-reach" value={reach} onChange={(e) => setReach(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-imp" className="block text-xs font-medium text-[#171717]">
                  Impressions
                </label>
                <Input
                  id="pr-imp"
                  placeholder="Optional"
                  value={impressions}
                  onChange={(e) => setImpressions(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-eng" className="block text-xs font-medium text-[#171717]">
                  Engagements
                </label>
                <Input
                  id="pr-eng"
                  value={engagements}
                  onChange={(e) => setEngagements(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-clicks" className="block text-xs font-medium text-[#171717]">
                  Clicks
                </label>
                <Input id="pr-clicks" value={clicks} onChange={(e) => setClicks(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-conv" className="block text-xs font-medium text-[#171717]">
                  Conversions
                </label>
                <Input
                  id="pr-conv"
                  value={conversions}
                  onChange={(e) => setConversions(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-spend" className="block text-xs font-medium text-[#171717]">
                  Spend (₹)
                </label>
                <Input
                  id="pr-spend"
                  value={spendInr}
                  onChange={(e) => setSpendInr(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pr-rev" className="block text-xs font-medium text-[#171717]">
                  Revenue (₹)
                </label>
                <Input
                  id="pr-rev"
                  value={revenueInr}
                  onChange={(e) => setRevenueInr(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              {editingRecord && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditingRecord(null)}
                >
                  Cancel edit
                </Button>
              )}
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting
                  ? "Saving..."
                  : editingRecord
                    ? "Save corrected figures"
                    : "Save daily record"}
              </Button>
            </div>
          </form>
        )}

        {/* Stored Performance Log Table */}
        {dashboard && dashboard.records.length > 0 && (
          <div className="overflow-x-auto border-t border-[#E5E7EB] pt-4">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#737373]">
                  <th className="py-2 pr-2">Date</th>
                  <th className="px-2 py-2">Campaign</th>
                  <th className="px-2 py-2">Channel</th>
                  <th className="px-2 py-2 text-right">Reach</th>
                  <th className="px-2 py-2 text-right">Clicks</th>
                  <th className="px-2 py-2 text-right">Conv</th>
                  <th className="px-2 py-2 text-right">Spend</th>
                  <th className="px-2 py-2 text-right">Revenue</th>
                  <th className="px-2 py-2">Source</th>
                  <th className="py-2 pl-2 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {dashboard.records.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2 pr-2 font-mono">{rec.date}</td>
                    <td className="px-2 py-2 text-[#525252]">
                      {campaignMap[rec.campaign_id] ?? "Campaign"}
                    </td>
                    <td className="px-2 py-2 font-medium text-[#171717]">{rec.platform}</td>
                    <td className="px-2 py-2 text-right">{rec.reach}</td>
                    <td className="px-2 py-2 text-right">{rec.clicks}</td>
                    <td className="px-2 py-2 text-right font-medium text-[#171717]">
                      {rec.conversions}
                    </td>
                    <td className="px-2 py-2 text-right">{formatInrFromPaise(rec.spend_paise)}</td>
                    <td className="px-2 py-2 text-right font-medium text-[#166534]">
                      {formatInrFromPaise(rec.attributed_revenue_paise)}
                    </td>
                    <td className="px-2 py-2">
                      <StatusBadge tone={rec.data_source === "demo" ? "warning" : "neutral"}>
                        {rec.data_source}
                      </StatusBadge>
                    </td>
                    <td className="py-2 pl-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${rec.date} ${rec.platform}`}
                        onClick={() => startEditRow(rec)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
