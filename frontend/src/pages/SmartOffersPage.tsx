import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Info, Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { WorkspaceGuardCard } from "@/components/WorkspaceGuardCard";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { formatInrFromPaise, parseInrToPaise } from "@/lib/utils";
import { ApiRequestError } from "@/services/apiClient";
import { listProducts } from "@/services/businessApi";
import {
  calculateCampaignEconomics,
  listCampaigns,
  listSavedOffers,
  saveSmartOffer,
  simulateSmartOffer,
} from "@/services/marketingApi";
import type {
  CampaignEconomicsResponse,
  CampaignRecord,
  OfferRecord,
  OfferSavePayload,
  OfferSimulationResponse,
  ProductRecord,
} from "@/types/api";

export function SmartOffersPage() {
  const { accessToken, notifySessionExpired } = useAuth();
  const { activeBusiness } = useBusiness();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [savedOffers, setSavedOffers] = useState<OfferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [offerType, setOfferType] = useState<OfferSavePayload["offer_type"]>(
    "percentage_discount",
  );
  const [discountBps, setDiscountBps] = useState<number>(1000); // 10.00%
  const [targetMarginBps, setTargetMarginBps] = useState<number>(2500); // 25.00%

  const [simulation, setSimulation] = useState<OfferSimulationResponse | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [saving, setSaving] = useState(false);

  // Campaign contribution-profit & break-even calculator state
  const [adSpendInr, setAdSpendInr] = useState<string>("2000");
  const [expectedUnits, setExpectedUnits] = useState<string>("40");
  const [economics, setEconomics] = useState<CampaignEconomicsResponse | null>(null);

  const loadInitial = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !activeBusiness) return;
      setLoading(true);
      setError(null);
      try {
        const [prods, camps, offers] = await Promise.all([
          listProducts(accessToken, activeBusiness.id, { signal }),
          listCampaigns(accessToken, activeBusiness.id, signal),
          listSavedOffers(accessToken, activeBusiness.id, signal),
        ]);
        setProducts(prods);
        setCampaigns(camps);
        setSavedOffers(offers);
        if (prods.length > 0) {
          setSelectedProductId((prev) => prev || prods[0].id);
        }
        if (camps.length > 0) {
          setSelectedCampaignId((prev) => prev || camps[0].id);
        }
        setLoading(false);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError && err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setError(err instanceof Error ? err.message : "Unable to load Smart Offers.");
      }
    },
    [accessToken, activeBusiness, notifySessionExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadInitial(controller.signal);
    return () => controller.abort();
  }, [loadInitial]);

  useEffect(() => {
    if (!accessToken || !selectedProductId) {
      setSimulation(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSimulating(true);
      simulateSmartOffer(
        accessToken,
        {
          product_id: selectedProductId,
          discount_basis_points: discountBps,
          target_min_margin_basis_points: targetMarginBps,
        },
        controller.signal,
      )
        .then((res) => {
          setSimulation(res);
          setSimulating(false);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setSimulating(false);
          setError(err instanceof Error ? err.message : "Could not calculate offer.");
        });
    }, 80);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [accessToken, selectedProductId, discountBps, targetMarginBps]);

  useEffect(() => {
    if (!accessToken || !selectedProductId) {
      setEconomics(null);
      return;
    }
    const spendPaise = parseInrToPaise(adSpendInr);
    const units = Number.parseInt(expectedUnits.trim(), 10);
    if (spendPaise === null || !Number.isFinite(units) || units < 0) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      calculateCampaignEconomics(
        accessToken,
        {
          product_id: selectedProductId,
          discount_basis_points: discountBps,
          ad_spend_paise: spendPaise,
          expected_units_sold: units,
        },
        controller.signal,
      )
        .then((res) => setEconomics(res))
        .catch(() => {
          // Non-blocking secondary calculator.
        });
    }, 100);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [accessToken, selectedProductId, discountBps, adSpendInr, expectedUnits]);

  if (!activeBusiness) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Smart offers</h1>
        <WorkspaceGuardCard moduleName="Smart offers" />
      </div>
    );
  }

  const handleSaveOffer = async () => {
    if (!accessToken || !simulation || !simulation.is_safe_to_save || saving) return;
    setError(null);
    setNotice(null);
    if (!selectedCampaignId) {
      setError("Create and select a saved campaign before attaching a promotional offer.");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveSmartOffer(accessToken, {
        business_id: activeBusiness.id,
        campaign_id: selectedCampaignId,
        product_id: selectedProductId,
        offer_type: offerType,
        discount_basis_points: discountBps,
        target_min_margin_basis_points: targetMarginBps,
      });
      setSavedOffers((prev) => [saved, ...prev]);
      setNotice(
        `Saved ${discountBps / 100}% offer (${formatInrFromPaise(saved.final_price_paise)}) to campaign.`,
      );
      setSaving(false);
    } catch (err: unknown) {
      setSaving(false);
      setError(err instanceof Error ? err.message : "Could not save offer.");
    }
  };

  const productById = Object.fromEntries(products.map((p) => [p.id, p]));
  const campaignById = Object.fromEntries(campaigns.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Smart offers</h1>
        <p className="mt-1 text-sm text-[#737373]">
          Deterministic Python profit-protection engine. Test discounts safely before launching
          promotions.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-md border border-[#E5E7EB] bg-white px-4 py-3 text-xs text-[#525252]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#166534]" />
        <span>
          <strong>Accounting scope:</strong> Unit gross profit equals discounted selling price minus
          unit variable cost. Fixed shop overheads, GST/taxes, and advertising spend are excluded
          unless included in your unit variable cost.
        </span>
      </div>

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

      {!loading && products.length === 0 ? (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <h2 className="text-base font-semibold text-[#171717]">Add products to calculate offers</h2>
          <p className="mt-1 text-sm text-[#737373]">
            Add a product with selling price and variable cost in your business profile first.
          </p>
          <div className="mt-4">
            <Link to="/business-profile#products">
              <Button variant="primary" size="sm">
                <Plus className="h-4 w-4" />
                Add product
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Interactive Calculator Controls */}
          <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-base font-semibold text-[#171717]">Discount & margin simulator</h2>
              {simulating && <span className="text-xs text-[#737373]">Recalculating...</span>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="so-product" className="block text-xs font-medium text-[#171717]">
                  Select product
                </label>
                <select
                  id="so-product"
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatInrFromPaise(p.selling_price_paise)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="so-type" className="block text-xs font-medium text-[#171717]">
                  Offer structure
                </label>
                <select
                  id="so-type"
                  value={offerType}
                  onChange={(e) =>
                    setOfferType(e.target.value as OfferSavePayload["offer_type"])
                  }
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
                >
                  <option value="percentage_discount">Percentage discount</option>
                  <option value="fixed_price_offer">Fixed-price special</option>
                  <option value="limited_time_offer">Limited-time window offer</option>
                </select>
              </div>
            </div>

            {/* Discount Slider */}
            <div className="space-y-2 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="so-discount-slider" className="font-semibold text-[#171717]">
                  Promotional discount
                </label>
                <span className="font-mono text-sm font-semibold text-[#166534] tabular-nums">
                  {(discountBps / 100).toFixed(1)}%
                </span>
              </div>
              <input
                id="so-discount-slider"
                type="range"
                min={0}
                max={7500}
                step={50}
                value={discountBps}
                onChange={(e) => setDiscountBps(Number(e.target.value))}
                className="w-full accent-[#166534] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[#737373] tabular-nums">
                <span>0%</span>
                <span>
                  Safe limit:{" "}
                  {simulation?.max_safe_discount_pct !== null &&
                  simulation?.max_safe_discount_pct !== undefined
                    ? `${simulation.max_safe_discount_pct.toFixed(2)}%`
                    : "Unavailable"}
                </span>
                <span>
                  Break-even: {simulation ? `${simulation.max_breakeven_discount_pct.toFixed(2)}%` : "—"}
                </span>
                <span>75%</span>
              </div>
            </div>

            {/* Minimum Required Gross Margin Slider */}
            <div className="space-y-2 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="so-margin-slider" className="font-semibold text-[#171717]">
                  Minimum required gross margin floor
                </label>
                <span className="font-mono text-sm font-semibold text-[#171717] tabular-nums">
                  {(targetMarginBps / 100).toFixed(0)}%
                </span>
              </div>
              <input
                id="so-margin-slider"
                type="range"
                min={0}
                max={7000}
                step={500}
                value={targetMarginBps}
                onChange={(e) => setTargetMarginBps(Number(e.target.value))}
                className="w-full accent-[#166534] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[#737373] tabular-nums">
                <span>0% (Break-even)</span>
                <span>25%</span>
                <span>50%</span>
                <span>70%</span>
              </div>
            </div>

            {/* Attach & Save to Campaign */}
            <div className="border-t border-[#E5E7EB] pt-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <label htmlFor="so-campaign" className="block text-xs font-medium text-[#171717]">
                    Attach offer to saved campaign
                  </label>
                  <select
                    id="so-campaign"
                    value={selectedCampaignId}
                    onChange={(e) => setSelectedCampaignId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
                  >
                    <option value="">Select campaign...</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  type="button"
                  disabled={!simulation?.is_safe_to_save || !selectedCampaignId || saving}
                  onClick={() => void handleSaveOffer()}
                >
                  {saving ? "Saving..." : "Save safe offer"}
                </Button>
              </div>
              {campaigns.length === 0 && (
                <p className="text-xs text-[#737373]">
                  No campaigns saved yet.{" "}
                  <Link to="/campaigns" className="font-medium text-[#166534] hover:underline">
                    Create a campaign
                  </Link>{" "}
                  to attach this offer.
                </p>
              )}
            </div>
          </section>

          {/* Deterministic Python Simulation Breakdown */}
          <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-base font-semibold text-[#171717]">Unit economics</h2>
              {simulation && (
                <StatusBadge
                  tone={
                    simulation.safety_status === "safe"
                      ? "accent"
                      : simulation.safety_status === "below_target_margin"
                        ? "warning"
                        : "error"
                  }
                >
                  {simulation.safety_status === "safe" ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Margin protected
                    </>
                  ) : simulation.safety_status === "below_target_margin" ? (
                    "Below margin floor"
                  ) : (
                    "Unit loss — blocked"
                  )}
                </StatusBadge>
              )}
            </div>

            {simulation ? (
              <>
                {simulation.warning_message && (
                  <div
                    role="alert"
                    className={`flex items-start gap-2 rounded-md border px-3 py-2.5 text-xs ${
                      simulation.safety_status === "below_target_margin"
                        ? "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]"
                        : "border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]"
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{simulation.warning_message}</span>
                  </div>
                )}

                <dl className="divide-y divide-[#E5E7EB] text-xs tabular-nums">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#737373]">Original selling price</dt>
                    <dd className="font-medium text-[#171717]">
                      {formatInrFromPaise(simulation.original_price_paise)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#737373]">Variable cost per unit</dt>
                    <dd className="text-[#525252]">
                      {formatInrFromPaise(simulation.variable_cost_paise)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#737373]">Current gross profit & margin</dt>
                    <dd className="font-medium text-[#171717]">
                      {formatInrFromPaise(simulation.current_gross_profit_paise)}{" "}
                      ({simulation.current_gross_margin_pct !== null
                        ? `${simulation.current_gross_margin_pct.toFixed(2)}%`
                        : "—"})
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="font-semibold text-[#171717]">Discounted offer price</dt>
                    <dd className="text-sm font-semibold text-[#171717]">
                      {formatInrFromPaise(simulation.final_price_paise)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="font-semibold text-[#171717]">Gross profit after discount</dt>
                    <dd
                      className={`text-sm font-semibold ${
                        simulation.gross_profit_after_discount_paise >= 0
                          ? "text-[#166534]"
                          : "text-[#991B1B]"
                      }`}
                    >
                      {formatInrFromPaise(simulation.gross_profit_after_discount_paise)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#737373]">Gross margin after discount</dt>
                    <dd className="font-medium text-[#171717]">
                      {simulation.gross_margin_after_discount_pct !== null
                        ? `${simulation.gross_margin_after_discount_pct.toFixed(2)}%`
                        : "Unavailable"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#737373]">Minimum price for {simulation.target_min_margin_pct}% margin</dt>
                    <dd className="font-medium text-[#171717]">
                      {simulation.min_safe_offer_price_paise !== null
                        ? formatInrFromPaise(simulation.min_safe_offer_price_paise)
                        : "Unattainable"}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#737373]">Max break-even discount</dt>
                    <dd className="font-medium text-[#171717]">
                      {simulation.max_breakeven_discount_pct.toFixed(2)}%
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="py-6 text-center text-xs text-[#737373]">
                Select a product to view profit boundaries.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Campaign Contribution-Profit & Break-Even Sales Calculator */}
      {simulation && (
        <section
          aria-labelledby="campaign-breakeven-heading"
          className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <div>
              <h2
                id="campaign-breakeven-heading"
                className="text-base font-semibold text-[#171717]"
              >
                Campaign contribution-profit &amp; break-even sales calculator
              </h2>
              <p className="text-xs text-[#595959]">
                Exact Python integer-paise calculation of how many confirmed sales are required to
                recover your advertising spend at the selected discount.
              </p>
            </div>
            {economics && (
              <StatusBadge
                tone={
                  economics.profit_status === "profitable"
                    ? "accent"
                    : economics.profit_status === "breakeven"
                      ? "neutral"
                      : "error"
                }
              >
                {economics.profit_status === "profitable"
                  ? "Net contribution positive"
                  : economics.profit_status === "breakeven"
                    ? "Break-even"
                    : economics.profit_status === "unviable_unit_margin"
                      ? "Unviable unit margin"
                      : "Below break-even"}
              </StatusBadge>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="so-ad-spend" className="block text-xs font-medium text-[#171717]">
                Campaign ad spend (₹)
              </label>
              <Input
                id="so-ad-spend"
                inputMode="decimal"
                value={adSpendInr}
                onChange={(e) => setAdSpendInr(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="so-expected-units" className="block text-xs font-medium text-[#171717]">
                Projected confirmed sales (units)
              </label>
              <Input
                id="so-expected-units"
                inputMode="numeric"
                value={expectedUnits}
                onChange={(e) => setExpectedUnits(e.target.value)}
              />
            </div>
            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3">
              <p className="text-[11px] text-[#595959]">Break-even confirmed sales</p>
              <p className="mt-1 text-lg font-semibold text-[#171717] tabular-nums">
                {economics?.break_even_units !== null && economics?.break_even_units !== undefined
                  ? `${economics.break_even_units} unit(s)`
                  : "Unattainable"}
              </p>
              <p className="text-[11px] text-[#595959] tabular-nums">
                {economics?.break_even_revenue_paise !== null &&
                economics?.break_even_revenue_paise !== undefined
                  ? `Revenue needed: ${formatInrFromPaise(economics.break_even_revenue_paise)}`
                  : "Raise offer price above cost"}
              </p>
            </div>
            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3">
              <p className="text-[11px] text-[#595959]">Net contribution profit</p>
              <p
                className={`mt-1 text-lg font-semibold tabular-nums ${
                  (economics?.net_contribution_profit_paise ?? 0) >= 0
                    ? "text-[#166534]"
                    : "text-[#991B1B]"
                }`}
              >
                {economics ? formatInrFromPaise(economics.net_contribution_profit_paise) : "—"}
              </p>
              <p className="text-[11px] text-[#595959] tabular-nums">
                Contribution ROAS:{" "}
                {economics?.contribution_roas !== null && economics?.contribution_roas !== undefined
                  ? `${economics.contribution_roas.toFixed(2)}x`
                  : "N/A"}
              </p>
            </div>
          </div>

          {economics && (
            <p className="text-xs leading-5 text-[#525252]">{economics.explanation}</p>
          )}
        </section>
      )}

      {/* Deterministic Offer Recommendations */}
      {simulation && simulation.suggestions.length > 0 && (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#171717]">
              Recommended profit-safe promotional structures
            </h2>
            <p className="text-xs text-[#737373]">
              Calculated deterministically from your unit cost and {simulation.target_min_margin_pct}%
              margin floor.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {simulation.suggestions.map((sug, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#171717]">{sug.title}</span>
                    <StatusBadge tone="accent">
                      {(sug.discount_basis_points / 100).toFixed(1)}% off
                    </StatusBadge>
                  </div>
                  <p className="text-xs font-medium text-[#166534]">{sug.headline}</p>
                  <p className="text-xs text-[#525252]">{sug.rationale}</p>
                </div>

                <div className="space-y-2 border-t border-[#E5E7EB] pt-2.5 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#737373]">Unit profit:</span>
                    <span className="font-semibold text-[#171717]">
                      {formatInrFromPaise(sug.gross_profit_paise)} (
                      {sug.gross_margin_pct !== null ? `${sug.gross_margin_pct.toFixed(1)}%` : "—"})
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setDiscountBps(sug.discount_basis_points);
                      setOfferType(sug.offer_type as OfferSavePayload["offer_type"]);
                    }}
                  >
                    Apply to simulator
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Saved Offers History */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#171717]">
          Saved campaign offers ({savedOffers.length})
        </h2>
        {savedOffers.length === 0 ? (
          <p className="text-xs text-[#737373]">No promotional offers saved to campaigns yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#737373]">
                  <th className="py-2 pr-3">Product</th>
                  <th className="px-3 py-2">Campaign</th>
                  <th className="px-3 py-2 text-right">Original</th>
                  <th className="px-3 py-2 text-right">Discount</th>
                  <th className="px-3 py-2 text-right">Offer price</th>
                  <th className="py-2 pl-3 text-right">Unit profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {savedOffers.map((off) => (
                  <tr key={off.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#171717]">
                      {productById[off.product_id]?.name ?? "Product"}
                    </td>
                    <td className="px-3 py-2.5 text-[#525252]">
                      {campaignById[off.campaign_id]?.name ?? "Campaign"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatInrFromPaise(off.original_price_paise)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {(off.discount_basis_points / 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#171717]">
                      {formatInrFromPaise(off.final_price_paise)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold text-[#166534]">
                      {formatInrFromPaise(off.gross_profit_paise)}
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
