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
import { AlertTriangle, ArrowRight, Info, ShieldCheck } from "lucide-react";
import { AccessibleChartTable } from "@/components/AccessibleChartTable";
import { BrandMark } from "@/components/BrandMark";
import { QrCodeCard } from "@/components/QrCodeCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatInrFromPaise, parseInrToPaise } from "@/lib/utils";
import {
  calculatePublicDemoEconomics,
  fetchPublicDemoWorkspace,
  previewPublicDemoContent,
  simulatePublicDemoOffer,
} from "@/services/marketingApi";
import type {
  CampaignEconomicsResponse,
  ContentPreviewResponse,
  ContentType,
  OfferSimulationResponse,
  PublicDemoWorkspace,
  SupportedLanguage,
} from "@/types/api";

export function PublicDemoPage() {
  const [demo, setDemo] = useState<PublicDemoWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive Offer & Break-Even state
  const [discountBps, setDiscountBps] = useState(1000);
  const [targetMarginBps, setTargetMarginBps] = useState(2500);
  const [adSpendInr, setAdSpendInr] = useState("2000");
  const [expectedUnits, setExpectedUnits] = useState("45");
  const [offerSim, setOfferSim] = useState<OfferSimulationResponse | null>(null);
  const [econSim, setEconSim] = useState<CampaignEconomicsResponse | null>(null);

  // Interactive Content Studio preview state
  const [contentLang, setContentLang] = useState<SupportedLanguage>("en");
  const [contentType, setContentType] = useState<ContentType>("instagram_caption");
  const [contentFocus, setContentFocus] = useState("Weekday 2 PM–6 PM chilled Cold Coffee special");
  const [contentPreview, setContentPreview] = useState<ContentPreviewResponse | null>(null);
  const [generatingContent, setGeneratingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicDemoWorkspace(controller.signal)
      .then((data) => {
        setDemo(data);
        setOfferSim(data.offer_simulation);
        setEconSim(data.campaign_economics);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load interactive demo.");
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!demo) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const spendPaise = parseInrToPaise(adSpendInr) ?? 200000;
      const units = Math.max(0, Number.parseInt(expectedUnits, 10) || 0);
      Promise.all([
        simulatePublicDemoOffer(
          {
            product_name: "Cold Coffee (350ml)",
            selling_price_paise: 12000,
            variable_cost_paise: 4500,
            discount_basis_points: discountBps,
            target_min_margin_basis_points: targetMarginBps,
          },
          controller.signal,
        ),
        calculatePublicDemoEconomics(
          {
            selling_price_paise: 12000,
            variable_cost_paise: 4500,
            discount_basis_points: discountBps,
            ad_spend_paise: spendPaise,
            expected_units_sold: units,
          },
          controller.signal,
        ),
      ])
        .then(([offerRes, econRes]) => {
          setOfferSim(offerRes);
          setEconSim(econRes);
        })
        .catch(() => {
          // Ignore aborted requests.
        });
    }, 100);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [demo, discountBps, targetMarginBps, adSpendInr, expectedUnits]);

  const handleGenerateDemoContent = async () => {
    if (generatingContent) return;
    setGeneratingContent(true);
    setContentError(null);
    try {
      const res = await previewPublicDemoContent({
        platform: contentType === "whatsapp_message" ? "WhatsApp" : "Instagram",
        content_type: contentType,
        language: contentLang,
        custom_focus: contentFocus.trim() || "Afternoon cold coffee offer",
      });
      setContentPreview(res);
    } catch (err: unknown) {
      setContentError(
        err instanceof Error ? err.message : "Preview quota reached. Try again later or sign in.",
      );
    } finally {
      setGeneratingContent(false);
    }
  };

  const promoUrl = `${window.location.origin}/p/demo-monsoon-cold-coffee`;

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#171717]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#166534] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-4 sm:px-6">
          <Link to="/" className="focus-visible:rounded-md">
            <BrandMark />
          </Link>
          <nav aria-label="Demo navigation" className="flex items-center gap-2 sm:gap-3">
            <Link to="/login">
              <Button variant="secondary" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">
                Create workspace
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1120px] space-y-6 px-4 py-8 sm:px-6">
        {/* Explicit sample data isolation banner */}
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-xs text-[#92400E]"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Isolated Public Sample Demo — Monsoon Brew Café (Fictional Data)
              </p>
              <p className="mt-0.5 leading-5">
                Every figure on this page is explicitly labelled <code className="font-mono">demo</code>{" "}
                sample data. No private merchant workspace is accessible here. Create a free account
                to persist your own products, campaigns, tracking links, and analytics under
                PostgreSQL RLS.
              </p>
            </div>
          </div>
          <Link to="/register" className="shrink-0">
            <Button variant="secondary" size="sm">
              Create your own workspace
            </Button>
          </Link>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
            Interactive MarketMate AI Demo
          </h1>
          <p className="text-sm text-[#595959]">
            Test live Python profit protection, break-even campaign math, QR promotional tracking,
            multilingual copy generation, and Recharts analytics.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs text-[#991B1B]"
          >
            {error}
          </div>
        )}

        {loading || !demo ? (
          <div
            role="status"
            className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#595959]"
          >
            Loading interactive sample workspace...
          </div>
        ) : (
          <>
            {/* 1. Live Python Profit Protection & Break-Even Calculator */}
            <section
              aria-labelledby="demo-offers-heading"
              className="grid gap-6 lg:grid-cols-12"
            >
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-5 lg:col-span-7">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div>
                    <h2 id="demo-offers-heading" className="text-base font-semibold text-[#171717]">
                      1. Profit-protection & campaign break-even simulator
                    </h2>
                    <p className="text-xs text-[#595959]">
                      Live FastAPI Python calculations on Cold Coffee (₹120 price · ₹45 variable cost).
                    </p>
                  </div>
                  <StatusBadge tone="neutral">Sample product</StatusBadge>
                </div>

                <div className="space-y-3 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="demo-discount" className="font-semibold text-[#171717]">
                      Promotional discount
                    </label>
                    <span className="font-mono font-semibold text-[#166534] tabular-nums">
                      {(discountBps / 100).toFixed(1)}%
                    </span>
                  </div>
                  <input
                    id="demo-discount"
                    type="range"
                    min={0}
                    max={7500}
                    step={50}
                    value={discountBps}
                    onChange={(e) => setDiscountBps(Number(e.target.value))}
                    className="w-full accent-[#166534] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-xs pt-2">
                    <label htmlFor="demo-margin" className="font-semibold text-[#171717]">
                      Minimum gross margin floor
                    </label>
                    <span className="font-mono font-semibold text-[#171717] tabular-nums">
                      {(targetMarginBps / 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    id="demo-margin"
                    type="range"
                    min={0}
                    max={6500}
                    step={500}
                    value={targetMarginBps}
                    onChange={(e) => setTargetMarginBps(Number(e.target.value))}
                    className="w-full accent-[#166534] cursor-pointer"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="demo-spend" className="block text-xs font-medium text-[#171717]">
                      Planned ad spend (₹)
                    </label>
                    <Input
                      id="demo-spend"
                      inputMode="decimal"
                      value={adSpendInr}
                      onChange={(e) => setAdSpendInr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="demo-units" className="block text-xs font-medium text-[#171717]">
                      Expected confirmed sales (units)
                    </label>
                    <Input
                      id="demo-units"
                      inputMode="numeric"
                      value={expectedUnits}
                      onChange={(e) => setExpectedUnits(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4 lg:col-span-5">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <h3 className="text-sm font-semibold text-[#171717]">Live Python economics</h3>
                  {offerSim && (
                    <StatusBadge
                      tone={
                        offerSim.safety_status === "safe"
                          ? "accent"
                          : offerSim.safety_status === "below_target_margin"
                            ? "warning"
                            : "error"
                      }
                    >
                      {offerSim.safety_status === "safe" ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Safe offer
                        </>
                      ) : offerSim.safety_status === "below_target_margin" ? (
                        "Below floor"
                      ) : (
                        "Loss — blocked"
                      )}
                    </StatusBadge>
                  )}
                </div>

                {offerSim?.warning_message && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{offerSim.warning_message}</span>
                  </div>
                )}

                {offerSim && econSim && (
                  <dl className="divide-y divide-[#E5E7EB] text-xs tabular-nums">
                    <div className="flex justify-between py-2">
                      <dt className="text-[#595959]">Offer price</dt>
                      <dd className="font-semibold text-[#171717]">
                        {formatInrFromPaise(offerSim.final_price_paise)}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#595959]">Unit gross profit</dt>
                      <dd
                        className={`font-semibold ${
                          offerSim.gross_profit_after_discount_paise >= 0
                            ? "text-[#166534]"
                            : "text-[#991B1B]"
                        }`}
                      >
                        {formatInrFromPaise(offerSim.gross_profit_after_discount_paise)} (
                        {offerSim.gross_margin_after_discount_pct !== null
                          ? `${offerSim.gross_margin_after_discount_pct.toFixed(1)}%`
                          : "—"}
                        )
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#595959]">Break-even confirmed sales</dt>
                      <dd className="font-semibold text-[#171717]">
                        {econSim.break_even_units !== null
                          ? `${econSim.break_even_units} unit(s)`
                          : "Unattainable"}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#595959]">Net campaign contribution profit</dt>
                      <dd
                        className={`font-semibold ${
                          econSim.net_contribution_profit_paise >= 0
                            ? "text-[#166534]"
                            : "text-[#991B1B]"
                        }`}
                      >
                        {formatInrFromPaise(econSim.net_contribution_profit_paise)}
                      </dd>
                    </div>
                  </dl>
                )}

                {econSim && <p className="text-[11px] leading-5 text-[#595959]">{econSim.explanation}</p>}
              </div>
            </section>

            {/* 2. First-Party QR Tracking Link & Funnel + 3. Multilingual AI Content Preview */}
            <div className="grid gap-6 lg:grid-cols-12">
              <section
                aria-labelledby="demo-tracking-heading"
                className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4 lg:col-span-5"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div>
                    <h2
                      id="demo-tracking-heading"
                      className="text-base font-semibold text-[#171717]"
                    >
                      2. First-party tracking link & QR
                    </h2>
                    <p className="text-xs text-[#595959]">
                      Visits & CTA clicks are kept separate from confirmed sales.
                    </p>
                  </div>
                  <StatusBadge tone="warning">Sample funnel</StatusBadge>
                </div>

                <QrCodeCard
                  url={promoUrl}
                  label="Monsoon Brew Café sample promo page"
                  slug="demo-monsoon-cold-coffee"
                  compact
                />

                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  <div className="rounded border border-[#E5E7EB] bg-[#F8F9FB] p-2.5">
                    <p className="text-[11px] text-[#595959]">Tracked visits</p>
                    <p className="mt-0.5 text-base font-semibold text-[#171717]">
                      {demo.sample_funnel.page_visits}
                    </p>
                  </div>
                  <div className="rounded border border-[#E5E7EB] bg-[#F8F9FB] p-2.5">
                    <p className="text-[11px] text-[#595959]">CTA clicks</p>
                    <p className="mt-0.5 text-base font-semibold text-[#171717]">
                      {demo.sample_funnel.cta_clicks}
                    </p>
                  </div>
                  <div className="rounded border border-[#E5E7EB] bg-[#F8F9FB] p-2.5">
                    <p className="text-[11px] text-[#595959]">Inquiries</p>
                    <p className="mt-0.5 text-base font-semibold text-[#171717]">
                      {demo.sample_funnel.inquiry_intents}
                    </p>
                  </div>
                  <div className="rounded border border-[#C6DFCA] bg-[#EAF2EB] p-2.5">
                    <p className="text-[11px] text-[#166534]">Confirmed sales</p>
                    <p className="mt-0.5 text-base font-semibold text-[#166534]">
                      {demo.sample_funnel.confirmed_redemptions}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#595959]">{demo.sample_funnel.disclosure}</p>
              </section>

              <section
                aria-labelledby="demo-content-heading"
                className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4 lg:col-span-7"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div>
                    <h2
                      id="demo-content-heading"
                      className="text-base font-semibold text-[#171717]"
                    >
                      3. English, Hindi & Marathi copy preview
                    </h2>
                    <p className="text-xs text-[#595959]">
                      Rate-limited public preview powered by Gemini with deterministic fallback.
                    </p>
                  </div>
                  {contentPreview && (
                    <StatusBadge
                      tone={contentPreview.generation_source === "ai_generated" ? "accent" : "neutral"}
                    >
                      {contentPreview.generation_source === "ai_generated"
                        ? "Live AI"
                        : "Fallback template"}
                    </StatusBadge>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="demo-lang" className="block text-xs font-medium text-[#171717]">
                      Language
                    </label>
                    <select
                      id="demo-lang"
                      value={contentLang}
                      onChange={(e) => setContentLang(e.target.value as SupportedLanguage)}
                      className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi (हिन्दी)</option>
                      <option value="mr">Marathi (मराठी)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="demo-ctype" className="block text-xs font-medium text-[#171717]">
                      Format
                    </label>
                    <select
                      id="demo-ctype"
                      value={contentType}
                      onChange={(e) => setContentType(e.target.value as ContentType)}
                      className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
                    >
                      <option value="instagram_caption">Instagram caption</option>
                      <option value="reel_hook">Instagram Reel hook</option>
                      <option value="whatsapp_message">WhatsApp broadcast</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="demo-focus" className="block text-xs font-medium text-[#171717]">
                    Promotional angle
                  </label>
                  <Input
                    id="demo-focus"
                    value={contentFocus}
                    onChange={(e) => setContentFocus(e.target.value)}
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={generatingContent}
                  onClick={() => void handleGenerateDemoContent()}
                >
                  {generatingContent ? "Generating preview..." : "Generate promotional copy"}
                </Button>

                {contentError && (
                  <div
                    role="alert"
                    className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]"
                  >
                    {contentError}
                  </div>
                )}

                {contentPreview && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-2 text-xs"
                  >
                    <p className="whitespace-pre-line text-[#171717]">
                      {contentPreview.draft.content_body}
                    </p>
                    {contentPreview.draft.call_to_action && (
                      <p className="font-medium text-[#166534]">
                        CTA: {contentPreview.draft.call_to_action}
                      </p>
                    )}
                    {contentPreview.draft.hashtags.length > 0 && (
                      <p className="text-[#595959]">{contentPreview.draft.hashtags.join(" ")}</p>
                    )}
                    <p className="text-[11px] text-[#595959]">{contentPreview.source_detail}</p>
                  </div>
                )}
              </section>
            </div>

            {/* 4. Sample Analytics & Recommendations */}
            <section
              aria-labelledby="demo-analytics-heading"
              className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                <div>
                  <h2
                    id="demo-analytics-heading"
                    className="text-base font-semibold text-[#171717]"
                  >
                    4. Python analytics & improvement intelligence (Sample Demo)
                  </h2>
                  <p className="text-xs text-[#595959]">
                    7-day sample campaign comparing Instagram and WhatsApp performance.
                  </p>
                </div>
                <StatusBadge tone="warning">14 sample demo records</StatusBadge>
              </div>

              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={demo.analytics.platform_series}>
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
                caption="Sample campaign platform spend and attributed revenue comparison"
                summaryText={`Total sample spend ${formatInrFromPaise(demo.analytics.summary.total_spend_paise)}, attributed revenue ${formatInrFromPaise(demo.analytics.summary.total_attributed_revenue_paise)}, ROAS ${demo.analytics.summary.roas ?? "N/A"}x.`}
                rows={demo.analytics.platform_series}
                columns={[
                  { header: "Platform", render: (r) => r.platform },
                  { header: "Clicks", align: "right", render: (r) => String(r.clicks) },
                  { header: "Conversions", align: "right", render: (r) => String(r.conversions) },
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
                ]}
              />

              <div className="grid gap-3 md:grid-cols-2 pt-2">
                {demo.analytics.recommendations.slice(0, 2).map((rec, idx) => (
                  <article
                    key={idx}
                    className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-1.5 text-xs"
                  >
                    <p className="text-[#171717]">
                      <strong>Observed:</strong> {rec.observation}
                    </p>
                    <p className="text-[#166534]">
                      <strong>Suggested experiment:</strong> {rec.suggested_action}
                    </p>
                    <p className="text-[11px] text-[#595959]">{rec.limitations}</p>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
