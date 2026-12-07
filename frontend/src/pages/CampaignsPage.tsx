import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Calendar, CheckCircle2, ChevronDown, ChevronUp, Pencil, Plus } from "lucide-react";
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
  generateCampaignPreview,
  listCampaigns,
  saveCampaign,
  updateCampaign,
} from "@/services/marketingApi";
import type {
  CampaignPlanPreview,
  CampaignRecord,
  CampaignStatus,
  ProductRecord,
  SupportedLanguage,
} from "@/types/api";

const PLATFORM_OPTIONS = ["Instagram", "WhatsApp", "Facebook"];

export function CampaignsPage() {
  const { accessToken, notifySessionExpired } = useAuth();
  const { activeBusiness } = useBusiness();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Campaign generator form state
  const [campaignName, setCampaignName] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [objective, setObjective] = useState("Increase local walk-ins and direct WhatsApp orders");
  const [budgetInr, setBudgetInr] = useState("2000");
  const [durationDays, setDurationDays] = useState<number>(7);
  const [startDate, setStartDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [platforms, setPlatforms] = useState<string[]>(["Instagram", "WhatsApp"]);
  const [language, setLanguage] = useState<SupportedLanguage>("en");

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<CampaignPlanPreview | null>(null);

  // Expandable details & inline edit
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingCampaign, setEditingCampaign] = useState<CampaignRecord | null>(null);
  const [editName, setEditName] = useState("");
  const [editObjective, setEditObjective] = useState("");
  const [editBudgetInr, setEditBudgetInr] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !activeBusiness) return;
      setLoading(true);
      setError(null);
      try {
        const [prods, camps] = await Promise.all([
          listProducts(accessToken, activeBusiness.id, { signal }),
          listCampaigns(accessToken, activeBusiness.id, signal),
        ]);
        setProducts(prods);
        setCampaigns(camps);
        const activeProds = prods.filter((p) => p.is_active);
        if (activeProds.length > 0) {
          setSelectedProductIds((prev) =>
            prev.length > 0 ? prev : [activeProds[0].id],
          );
        }
        setLanguage(activeBusiness.preferred_language);
        if (activeBusiness.marketing_budget_paise > 0) {
          setBudgetInr(paiseToInrInput(activeBusiness.marketing_budget_paise));
        }
        setLoading(false);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError && err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load campaigns.");
      }
    },
    [accessToken, activeBusiness, notifySessionExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadWorkspaceData(controller.signal);
    return () => controller.abort();
  }, [loadWorkspaceData]);

  if (!activeBusiness) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Campaigns</h1>
        <WorkspaceGuardCard moduleName="Campaign planning" />
      </div>
    );
  }

  const toggleProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const togglePlatform = (plat: string) => {
    setPlatforms((prev) =>
      prev.includes(plat)
        ? prev.length > 1
          ? prev.filter((p) => p !== plat)
          : prev
        : [...prev, plat],
    );
  };

  const handleGenerate = async (event: FormEvent) => {
    event.preventDefault();
    if (generating || !accessToken) return;
    setError(null);
    setNotice(null);

    if (!campaignName.trim()) {
      setError("Please enter a campaign name.");
      return;
    }
    if (selectedProductIds.length === 0) {
      setError("Select at least one product for this campaign.");
      return;
    }
    const budgetPaise = parseInrToPaise(budgetInr);
    if (budgetPaise === null) {
      setError("Enter a valid non-negative campaign budget in INR.");
      return;
    }

    setGenerating(true);
    try {
      const plan = await generateCampaignPreview(accessToken, {
        business_id: activeBusiness.id,
        campaign_name: campaignName.trim(),
        product_ids: selectedProductIds,
        objective: objective.trim() || "Grow local orders",
        budget_paise: budgetPaise,
        duration_days: durationDays,
        start_date: startDate || undefined,
        preferred_platforms: platforms,
        language,
      });
      setPreview(plan);
      setGenerating(false);
    } catch (err: unknown) {
      setGenerating(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        await notifySessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to generate campaign plan.");
    }
  };

  const handleSavePreview = async () => {
    if (!preview || saving || !accessToken) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveCampaign(accessToken, {
        business_id: activeBusiness.id,
        product_ids: selectedProductIds,
        name: preview.campaign_name,
        objective: preview.objective,
        start_date: preview.start_date,
        end_date: preview.end_date,
        budget_paise: preview.budget_paise,
        target_audience: preview.target_audience_summary,
        selected_channels: preview.selected_channels,
        strategy: preview.strategy,
        status: "planned",
        generation_source: preview.generation_source,
        segments: preview.segments,
        activities: preview.activities,
        contents: preview.contents,
      });
      setCampaigns((prev) => [saved, ...prev]);
      setPreview(null);
      setCampaignName("");
      setExpandedId(saved.id);
      setNotice(
        `Saved campaign "${saved.name}" along with customer segments, daily schedule, and promotional drafts.`,
      );
      setSaving(false);
    } catch (err: unknown) {
      setSaving(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        await notifySessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not save campaign.");
    }
  };

  const handleStatusChange = async (camp: CampaignRecord, nextStatus: CampaignStatus) => {
    if (!accessToken || updatingId) return;
    setUpdatingId(camp.id);
    setError(null);
    try {
      const updated = await updateCampaign(accessToken, camp.id, { status: nextStatus });
      setCampaigns((prev) =>
        prev.map((c) => (c.id === camp.id ? { ...c, status: updated.status } : c)),
      );
      setNotice(`Marked "${camp.name}" as ${nextStatus}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update campaign status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const startEditing = (camp: CampaignRecord) => {
    setEditingCampaign(camp);
    setEditName(camp.name);
    setEditObjective(camp.objective);
    setEditBudgetInr(paiseToInrInput(camp.budget_paise));
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingCampaign || !accessToken || updatingId) return;
    const budgetPaise = parseInrToPaise(editBudgetInr);
    if (!editName.trim() || budgetPaise === null) {
      setError("Provide a valid campaign name and INR budget.");
      return;
    }
    setUpdatingId(editingCampaign.id);
    try {
      const updated = await updateCampaign(accessToken, editingCampaign.id, {
        name: editName.trim(),
        objective: editObjective.trim(),
        budget_paise: budgetPaise,
      });
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === updated.id
            ? {
                ...c,
                name: updated.name,
                objective: updated.objective,
                budget_paise: updated.budget_paise,
              }
            : c,
        ),
      );
      setEditingCampaign(null);
      setNotice("Updated campaign details.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update campaign.");
    } finally {
      setUpdatingId(null);
    }
  };

  const statusTone = (status: CampaignStatus) => {
    if (status === "active") return "accent" as const;
    if (status === "completed") return "neutral" as const;
    return "warning" as const;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">Campaigns</h1>
        <p className="mt-1 text-sm text-[#737373]">
          Generate a complete product campaign plan, customer segments, and localized social copy in
          one step.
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
          <h2 className="text-base font-semibold text-[#171717]">Add a product before planning</h2>
          <p className="mt-1 text-sm text-[#737373]">
            Campaign generation requires at least one product or service in {activeBusiness.name}.
          </p>
          <div className="mt-4">
            <Link to="/business-profile#products">
              <Button variant="primary" size="sm">
                <Plus className="h-4 w-4" />
                Add first product
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="border-b border-[#E5E7EB] pb-4">
            <h2 className="text-base font-semibold text-[#171717]">Plan new campaign</h2>
            <p className="mt-0.5 text-xs text-[#737373]">
              Produces strategy, audience hypotheses, daily schedule, Instagram caption, Reel hook,
              and WhatsApp message in one structured pass.
            </p>
          </div>

          <form onSubmit={handleGenerate} className="mt-5 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="camp-name" className="block text-xs font-medium text-[#171717]">
                  Campaign name <span className="text-[#B91C1C]">*</span>
                </label>
                <Input
                  id="camp-name"
                  placeholder="e.g. Monsoon Cold Coffee 7-Day Push"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  maxLength={140}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="camp-obj" className="block text-xs font-medium text-[#171717]">
                  Marketing objective <span className="text-[#B91C1C]">*</span>
                </label>
                <Input
                  id="camp-obj"
                  placeholder="e.g. Drive 40 afternoon orders via Instagram & WhatsApp"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  maxLength={300}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="camp-budget" className="block text-xs font-medium text-[#171717]">
                  Campaign budget (INR)
                </label>
                <Input
                  id="camp-budget"
                  inputMode="decimal"
                  value={budgetInr}
                  onChange={(e) => setBudgetInr(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="camp-days" className="block text-xs font-medium text-[#171717]">
                    Duration
                  </label>
                  <select
                    id="camp-days"
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#171717]"
                  >
                    <option value={3}>3 days</option>
                    <option value={5}>5 days</option>
                    <option value={7}>7 days</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="camp-start" className="block text-xs font-medium text-[#171717]">
                    Start date
                  </label>
                  <Input
                    id="camp-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="camp-lang" className="block text-xs font-medium text-[#171717]">
                    Language
                  </label>
                  <select
                    id="camp-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                    className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm text-[#171717]"
                  >
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                    <option value="mr">Marathi</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#171717]">Featured products</p>
                <div className="flex flex-wrap gap-2">
                  {products.map((prod) => {
                    const checked = selectedProductIds.includes(prod.id);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => toggleProduct(prod.id)}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? "border-[#166534] bg-[#EAF2EB] text-[#166534]"
                            : "border-[#E5E7EB] bg-[#F8F9FB] text-[#525252] hover:bg-white"
                        }`}
                      >
                        {prod.name} ({formatInrFromPaise(prod.selling_price_paise)})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#171717]">Channels</p>
                <div className="flex flex-wrap gap-2">
                  {PLATFORM_OPTIONS.map((plat) => {
                    const checked = platforms.includes(plat);
                    return (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => togglePlatform(plat)}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? "border-[#166534] bg-[#EAF2EB] text-[#166534]"
                            : "border-[#E5E7EB] bg-[#F8F9FB] text-[#525252] hover:bg-white"
                        }`}
                      >
                        {plat}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E5E7EB] pt-4">
              <Button type="submit" disabled={generating}>
                {generating ? "Generating campaign plan..." : "Generate campaign preview"}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Campaign Preview Panel */}
      {preview && (
        <section className="rounded-lg border border-[#C6DFCA] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#171717]">
                  Preview: {preview.campaign_name}
                </h2>
                <StatusBadge
                  tone={preview.generation_source === "ai_generated" ? "accent" : "neutral"}
                >
                  {preview.generation_source === "ai_generated"
                    ? "Live AI generated"
                    : "Rule-based fallback"}
                </StatusBadge>
              </div>
              <p className="mt-1 text-xs text-[#737373]">{preview.source_detail}</p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPreview(null)}
                disabled={saving}
              >
                Discard
              </Button>
              <Button type="button" size="sm" onClick={handleSavePreview} disabled={saving}>
                {saving ? "Saving to Supabase..." : "Save campaign & assets"}
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <p className="text-xs font-semibold text-[#171717]">Strategy</p>
              <p className="mt-1 text-xs leading-5 text-[#525252]">{preview.strategy}</p>
            </div>
            <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4">
              <p className="text-xs font-semibold text-[#171717]">Marketing rationale</p>
              <p className="mt-1 text-xs leading-5 text-[#525252]">{preview.marketing_rationale}</p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.04em] text-[#737373]">
              Hypothesized customer groups ({preview.segments.length})
            </h3>
            <div className="mt-2 grid gap-3 md:grid-cols-3">
              {preview.segments.map((seg, idx) => (
                <div key={idx} className="rounded-md border border-[#E5E7EB] p-3.5 text-xs space-y-1.5">
                  <p className="font-semibold text-[#171717]">{seg.name}</p>
                  <p className="text-[#525252]">{seg.customer_needs}</p>
                  <p className="text-[11px] text-[#737373]">
                    Channels: {seg.recommended_channels.join(", ")}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.04em] text-[#737373]">
              Daily schedule ({preview.activities.length} days)
            </h3>
            <div className="mt-2 divide-y divide-[#E5E7EB] rounded-md border border-[#E5E7EB]">
              {preview.activities.map((act, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[#737373] tabular-nums">
                      {act.scheduled_date}
                    </span>
                    <StatusBadge tone="neutral">{act.platform}</StatusBadge>
                    <span className="font-medium text-[#171717]">{act.activity_type}</span>
                  </div>
                  <span className="text-[#525252] sm:max-w-md sm:text-right">{act.description}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.04em] text-[#737373]">
              Initial promotional copy ({preview.contents.length})
            </h3>
            <div className="mt-2 grid gap-3 md:grid-cols-3">
              {preview.contents.map((item, idx) => (
                <div key={idx} className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#171717]">{item.platform}</span>
                    <span className="text-[11px] text-[#737373]">{item.content_type}</span>
                  </div>
                  <p className="whitespace-pre-line text-[#171717] leading-5">{item.content_body}</p>
                  {item.call_to_action && (
                    <p className="font-medium text-[#166534]">CTA: {item.call_to_action}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Saved Campaigns List */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
          <h2 className="text-base font-semibold text-[#171717]">
            Saved campaigns ({campaigns.length})
          </h2>
        </div>

        {editingCampaign && (
          <form
            onSubmit={handleSaveEdit}
            className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-[#171717]">
              Edit campaign: {editingCampaign.name}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Campaign name"
              />
              <Input
                value={editObjective}
                onChange={(e) => setEditObjective(e.target.value)}
                placeholder="Objective"
              />
              <Input
                value={editBudgetInr}
                onChange={(e) => setEditBudgetInr(e.target.value)}
                placeholder="Budget INR"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setEditingCampaign(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={Boolean(updatingId)}>
                Save changes
              </Button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="py-6 text-center text-sm text-[#737373]">Loading campaigns...</p>
        ) : campaigns.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FB] py-8 text-center text-xs text-[#737373]">
            No saved campaigns yet. Generate and save your first campaign plan above.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {campaigns.map((camp) => {
              const expanded = expandedId === camp.id;
              return (
                <div key={camp.id} className="py-4 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#171717]">{camp.name}</h3>
                        <StatusBadge tone={statusTone(camp.status)}>{camp.status}</StatusBadge>
                        <StatusBadge tone="neutral">
                          {camp.generation_source === "ai_generated"
                            ? "Live AI"
                            : camp.generation_source === "fallback_template"
                              ? "Rule-based"
                              : "Manual"}
                        </StatusBadge>
                      </div>
                      <p className="text-xs text-[#737373]">
                        {camp.objective} · Budget:{" "}
                        <span className="font-medium text-[#171717] tabular-nums">
                          {formatInrFromPaise(camp.budget_paise)}
                        </span>
                        {camp.start_date && camp.end_date
                          ? ` · ${camp.start_date} to ${camp.end_date}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {camp.status !== "active" && (
                        <Button
                          type="button"
                          variant="subtle"
                          size="sm"
                          disabled={updatingId === camp.id}
                          onClick={() => void handleStatusChange(camp, "active")}
                        >
                          Mark active
                        </Button>
                      )}
                      {camp.status !== "completed" && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={updatingId === camp.id}
                          onClick={() => void handleStatusChange(camp, "completed")}
                        >
                          Mark completed
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${camp.name}`}
                        onClick={() => startEditing(camp)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={expanded}
                        aria-label={
                          expanded
                            ? `Hide schedule for ${camp.name}`
                            : `Show schedule for ${camp.name}`
                        }
                        onClick={() => setExpandedId(expanded ? null : camp.id)}
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {expanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 text-xs space-y-2.5">
                      <p className="text-[#525252]">
                        <span className="font-semibold text-[#171717]">Strategy: </span>
                        {camp.strategy || "No strategy text recorded."}
                      </p>
                      {camp.activities.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="font-semibold text-[#171717]">Scheduled activities:</p>
                          {camp.activities.map((act) => (
                            <div
                              key={act.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5"
                            >
                              <span>
                                <span className="font-mono text-[#737373]">{act.scheduled_date}</span>{" "}
                                · <strong>{act.platform}</strong> — {act.activity_type}
                              </span>
                              <span className="text-[#525252]">{act.description}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
