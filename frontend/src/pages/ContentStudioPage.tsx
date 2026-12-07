import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, CheckCircle2, Copy, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { WorkspaceGuardCard } from "@/components/WorkspaceGuardCard";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { ApiRequestError } from "@/services/apiClient";
import { listProducts } from "@/services/businessApi";
import {
  generateContentPreview,
  listCampaigns,
  listSavedContents,
  saveContentItem,
} from "@/services/marketingApi";
import type {
  CampaignRecord,
  ContentPreviewResponse,
  ContentType,
  GeneratedContentRecord,
  ProductRecord,
  SupportedLanguage,
} from "@/types/api";

const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  instagram_caption: "Instagram caption",
  whatsapp_message: "WhatsApp promotional message",
  reel_hook: "Short Reel hook & script",
};

const LANG_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  hi: "Hindi (हिन्दी)",
  mr: "Marathi (मराठी)",
};

export function ContentStudioPage() {
  const { accessToken, notifySessionExpired } = useAuth();
  const { activeBusiness } = useBusiness();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [savedItems, setSavedItems] = useState<GeneratedContentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Generator controls
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>("");
  const [contentType, setContentType] = useState<ContentType>("instagram_caption");
  const [language, setLanguage] = useState<SupportedLanguage>("en");
  const [customFocus, setCustomFocus] = useState("");

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<ContentPreviewResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !activeBusiness) return;
      setLoading(true);
      setError(null);
      try {
        const [prods, camps, contents] = await Promise.all([
          listProducts(accessToken, activeBusiness.id, { signal }),
          listCampaigns(accessToken, activeBusiness.id, signal),
          listSavedContents(accessToken, activeBusiness.id, undefined, signal),
        ]);
        setProducts(prods);
        setCampaigns(camps);
        setSavedItems(contents);
        if (prods.length > 0) {
          setSelectedProductId((prev) => prev || prods[0].id);
        }
        setLanguage(activeBusiness.preferred_language);
        setLoading(false);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError && err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load content studio.");
      }
    },
    [accessToken, activeBusiness, notifySessionExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  if (!activeBusiness) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
          Content studio
        </h1>
        <WorkspaceGuardCard moduleName="Content studio" />
      </div>
    );
  }

  const derivedPlatform = contentType === "whatsapp_message" ? "WhatsApp" : "Instagram";

  const runGenerate = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (generating || !accessToken) return;
    setError(null);
    setNotice(null);
    setGenerating(true);

    try {
      const res = await generateContentPreview(accessToken, {
        business_id: activeBusiness.id,
        campaign_id: selectedCampaignId || null,
        product_ids: selectedProductId ? [selectedProductId] : [],
        platform: derivedPlatform,
        content_type: contentType,
        language,
        custom_focus: customFocus.trim(),
      });
      setPreview(res);
      setGenerating(false);
    } catch (err: unknown) {
      setGenerating(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        await notifySessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Content generation failed.");
    }
  };

  const handleSaveDraft = async () => {
    if (!preview || saving || !accessToken) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveContentItem(accessToken, {
        business_id: activeBusiness.id,
        campaign_id: selectedCampaignId || null,
        platform: preview.draft.platform,
        content_type: preview.draft.content_type,
        language: preview.draft.language,
        content_body: preview.draft.content_body,
        call_to_action: preview.draft.call_to_action,
        hashtags: preview.draft.hashtags,
        generation_source: preview.generation_source,
      });
      setSavedItems((prev) => [saved, ...prev]);
      setNotice("Content saved to your workspace library.");
      setSaving(false);
    } catch (err: unknown) {
      setSaving(false);
      setError(err instanceof Error ? err.message : "Could not save content.");
    }
  };

  const copyText = async (
    id: string,
    body: string,
    cta: string,
    hashtags: string[],
  ) => {
    const combined = [
      body,
      cta ? `\n${cta}` : "",
      hashtags.length > 0 ? `\n${hashtags.join(" ")}` : "",
    ]
      .join("")
      .trim();
    try {
      await navigator.clipboard.writeText(combined);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      setNotice("Copy ready — select text manually if clipboard permission is restricted.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
          Content studio
        </h1>
        <p className="mt-1 text-sm text-[#737373]">
          Generate ready-to-share Instagram captions, Reel hooks, and WhatsApp messages in English,
          Hindi, and Marathi.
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

      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
        <form onSubmit={runGenerate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor="cs-type" className="block text-xs font-medium text-[#171717]">
                Format
              </label>
              <select
                id="cs-type"
                value={contentType}
                onChange={(e) => setContentType(e.target.value as ContentType)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
              >
                {(Object.keys(CONTENT_TYPE_LABELS) as ContentType[]).map((key) => (
                  <option key={key} value={key}>
                    {CONTENT_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cs-lang" className="block text-xs font-medium text-[#171717]">
                Language
              </label>
              <select
                id="cs-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
              >
                {(Object.keys(LANG_LABELS) as SupportedLanguage[]).map((lang) => (
                  <option key={lang} value={lang}>
                    {LANG_LABELS[lang]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cs-prod" className="block text-xs font-medium text-[#171717]">
                Featured product
              </label>
              <select
                id="cs-prod"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
              >
                <option value="">General business highlight</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cs-camp" className="block text-xs font-medium text-[#171717]">
                Link to campaign (optional)
              </label>
              <select
                id="cs-camp"
                value={selectedCampaignId}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-sm text-[#171717]"
              >
                <option value="">Standalone post</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="cs-focus" className="block text-xs font-medium text-[#171717]">
                Specific angle or offer highlight (optional)
              </label>
              <Input
                id="cs-focus"
                placeholder="e.g. Weekend evening pickup, fresh batch ready at 4 PM"
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                maxLength={240}
              />
            </div>
            <Button type="submit" disabled={generating}>
              {generating ? "Generating..." : "Generate copy"}
            </Button>
          </div>
        </form>

        {preview && (
          <div className="mt-6 rounded-md border border-[#C6DFCA] bg-[#F8F9FB] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge tone="accent">{preview.draft.platform}</StatusBadge>
                <StatusBadge
                  tone={preview.generation_source === "ai_generated" ? "accent" : "neutral"}
                >
                  {preview.source_detail}
                </StatusBadge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={generating}
                  onClick={() => void runGenerate()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regenerate
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void copyText(
                      "preview",
                      preview.draft.content_body,
                      preview.draft.call_to_action,
                      preview.draft.hashtags,
                    )
                  }
                >
                  {copiedId === "preview" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#166534]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSaveDraft}
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save content"}
                </Button>
              </div>
            </div>

            <p className="whitespace-pre-line text-sm leading-6 text-[#171717]">
              {preview.draft.content_body}
            </p>
            {preview.draft.call_to_action && (
              <p className="text-xs font-medium text-[#166534]">
                Call to action: {preview.draft.call_to_action}
              </p>
            )}
            {preview.draft.hashtags.length > 0 && (
              <p className="text-xs text-[#737373]">{preview.draft.hashtags.join(" ")}</p>
            )}
          </div>
        )}
      </section>

      {/* Saved Content Library */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#171717]">
          Saved promotional content ({savedItems.length})
        </h2>

        {loading ? (
          <p className="py-6 text-center text-sm text-[#737373]">Loading saved content...</p>
        ) : savedItems.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FB] py-8 text-center text-xs text-[#737373]">
            No saved content yet. Generate copy above or save a campaign plan to populate your
            library.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {savedItems.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge tone="accent">{item.platform}</StatusBadge>
                      <StatusBadge tone="neutral">{LANG_LABELS[item.language]}</StatusBadge>
                      <StatusBadge tone="neutral">
                        {item.generation_source === "ai_generated" ? "Live AI" : "Rule-based"}
                      </StatusBadge>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void copyText(
                          item.id,
                          item.content_body,
                          item.call_to_action,
                          item.hashtags,
                        )
                      }
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#166534]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>

                  <p className="whitespace-pre-line text-xs leading-5 text-[#171717]">
                    {item.content_body}
                  </p>
                </div>

                <div className="space-y-1 border-t border-[#E5E7EB] pt-2 text-xs">
                  {item.call_to_action && (
                    <p className="font-medium text-[#166534]">CTA: {item.call_to_action}</p>
                  )}
                  {item.hashtags.length > 0 && (
                    <p className="text-[#737373]">{item.hashtags.join(" ")}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
