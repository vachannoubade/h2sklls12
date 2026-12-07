import { useState, type FormEvent } from "react";
import { CheckCircle2, Link2, QrCode, ReceiptIndianRupee, RefreshCw, Trash2 } from "lucide-react";
import { QrCodeCard } from "@/components/QrCodeCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatInrFromPaise, parseInrToPaise } from "@/lib/utils";
import {
  createTrackingLink,
  deleteTrackingLink,
  recordConfirmedRedemption,
  updateTrackingLink,
} from "@/services/marketingApi";
import type {
  CampaignLinkRecord,
  CampaignRecord,
  CtaType,
  ProductRecord,
  TrackingFunnelSummary,
} from "@/types/api";

interface LiveTrackingPanelProps {
  accessToken: string;
  businessId: string;
  campaigns: CampaignRecord[];
  products: ProductRecord[];
  funnel: TrackingFunnelSummary | null;
  liveAutoRefresh: boolean;
  onToggleAutoRefresh: (enabled: boolean) => void;
  onRefresh: () => Promise<void>;
}

export function LiveTrackingPanel({
  accessToken,
  businessId,
  campaigns,
  products,
  funnel,
  liveAutoRefresh,
  onToggleAutoRefresh,
  onRefresh,
}: LiveTrackingPanelProps) {
  const [linkCampaignId, setLinkCampaignId] = useState(campaigns[0]?.id ?? "");
  const [channel, setChannel] = useState("Instagram Bio");
  const [headline, setHeadline] = useState("");
  const [description, setDescription] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Message on WhatsApp");
  const [ctaType, setCtaType] = useState<CtaType>("whatsapp");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [creatingLink, setCreatingLink] = useState(false);

  const [redCampaignId, setRedCampaignId] = useState(campaigns[0]?.id ?? "");
  const [redLinkId, setRedLinkId] = useState("");
  const [redProductId, setRedProductId] = useState(products[0]?.id ?? "");
  const [redQuantity, setRedQuantity] = useState("1");
  const [redAmountInr, setRedAmountInr] = useState("");
  const [redCode, setRedCode] = useState("");
  const [redNotes, setRedNotes] = useState("");
  const [savingRedemption, setSavingRedemption] = useState(false);

  const [selectedQrLink, setSelectedQrLink] = useState<CampaignLinkRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const effectiveLinkCamp = linkCampaignId || campaigns[0]?.id || "";
  const effectiveRedCamp = redCampaignId || campaigns[0]?.id || "";

  const handleCreateLink = async (event: FormEvent) => {
    event.preventDefault();
    if (creatingLink || !effectiveLinkCamp) return;
    setError(null);
    setNotice(null);

    if (headline.trim().length < 3) {
      setError("Enter a promotional headline (at least 3 characters).");
      return;
    }

    setCreatingLink(true);
    try {
      const created = await createTrackingLink(accessToken, {
        business_id: businessId,
        campaign_id: effectiveLinkCamp,
        channel: channel.trim() || "QR Poster",
        headline: headline.trim(),
        description: description.trim(),
        cta_label: ctaLabel.trim() || "Message on WhatsApp",
        cta_type: ctaType,
        destination_url: destinationUrl.trim(),
        promo_code: promoCode.trim(),
      });
      setSelectedQrLink(created);
      setHeadline("");
      setDescription("");
      setDestinationUrl("");
      setPromoCode("");
      setNotice(`Created first-party tracking link /p/${created.slug} with downloadable QR code.`);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not create tracking link.");
    } finally {
      setCreatingLink(false);
    }
  };

  const handleConfirmRedemption = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRedemption || !effectiveRedCamp) return;
    setError(null);
    setNotice(null);

    const qty = Number.parseInt(redQuantity.trim(), 10);
    const amountPaise = parseInrToPaise(redAmountInr);
    if (!Number.isFinite(qty) || qty < 1 || amountPaise === null) {
      setError("Enter a valid positive quantity and INR sale amount.");
      return;
    }

    setSavingRedemption(true);
    try {
      await recordConfirmedRedemption(accessToken, {
        business_id: businessId,
        campaign_id: effectiveRedCamp,
        link_id: redLinkId || null,
        product_id: redProductId || null,
        quantity: qty,
        sale_amount_paise: amountPaise,
        redemption_code: redCode.trim(),
        notes: redNotes.trim(),
        data_source: "tracked",
      });
      setRedQuantity("1");
      setRedAmountInr("");
      setRedCode("");
      setRedNotes("");
      setNotice("Recorded owner-confirmed sale redemption and updated conversion funnel.");
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not record confirmed redemption.");
    } finally {
      setSavingRedemption(false);
    }
  };

  const handleToggleLink = async (link: CampaignLinkRecord) => {
    setError(null);
    try {
      await updateTrackingLink(accessToken, link.id, { is_active: !link.is_active });
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update link status.");
    }
  };

  const handleDeleteLink = async (link: CampaignLinkRecord) => {
    setError(null);
    try {
      await deleteTrackingLink(accessToken, link.id);
      if (selectedQrLink?.id === link.id) setSelectedQrLink(null);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not delete tracking link.");
    }
  };

  const activeQr = selectedQrLink ?? funnel?.links[0] ?? null;

  return (
    <section
      aria-labelledby="live-tracking-heading"
      className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id="live-tracking-heading" className="text-base font-semibold text-[#171717]">
              First-party campaign tracking links, QR codes &amp; confirmed redemptions
            </h2>
            <StatusBadge tone="accent">First-party tracked</StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-[#595959]">
            Link visits and WhatsApp/Call CTA taps measure interest only. Completed sales require
            explicit owner confirmation below.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="live-refresh-toggle"
            className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-medium text-[#525252]"
          >
            <input
              id="live-refresh-toggle"
              type="checkbox"
              checked={liveAutoRefresh}
              onChange={(e) => onToggleAutoRefresh(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#166534]"
            />
            Live 15s refresh
          </label>
          <Button type="button" variant="secondary" size="sm" onClick={() => void onRefresh()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-2.5 text-xs text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-4 py-2.5 text-xs text-[#166534]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live Funnel Strip */}
      {funnel && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs tabular-nums">
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3">
            <p className="text-[#595959]">Page visits (deduped)</p>
            <p className="mt-1 text-xl font-semibold text-[#171717]">{funnel.page_visits}</p>
            <p className="text-[11px] text-[#595959]">{funnel.active_links_count} active link(s)</p>
          </div>
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3">
            <p className="text-[#595959]">CTA clicks (interest)</p>
            <p className="mt-1 text-xl font-semibold text-[#171717]">{funnel.cta_clicks}</p>
            <p className="text-[11px] text-[#595959]">
              Visit → CTA:{" "}
              {funnel.visit_to_cta_pct !== null ? `${funnel.visit_to_cta_pct.toFixed(1)}%` : "—"}
            </p>
          </div>
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3">
            <p className="text-[#595959]">Inquiry intents</p>
            <p className="mt-1 text-xl font-semibold text-[#171717]">{funnel.inquiry_intents}</p>
            <p className="text-[11px] text-[#595959]">Distinct from sales</p>
          </div>
          <div className="rounded-md border border-[#C6DFCA] bg-[#EAF2EB] p-3">
            <p className="text-[#166534]">Confirmed sales</p>
            <p className="mt-1 text-xl font-semibold text-[#166534]">
              {funnel.confirmed_redemptions}
            </p>
            <p className="text-[11px] text-[#166534]">
              CTA → Sale:{" "}
              {funnel.cta_to_redemption_pct !== null
                ? `${funnel.cta_to_redemption_pct.toFixed(1)}%`
                : "—"}
            </p>
          </div>
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3">
            <p className="text-[#595959]">Confirmed revenue</p>
            <p className="mt-1 text-xl font-semibold text-[#171717]">
              {formatInrFromPaise(funnel.confirmed_revenue_paise)}
            </p>
            <p className="text-[11px] text-[#166534]">
              Contribution: {formatInrFromPaise(funnel.confirmed_contribution_paise)}
            </p>
          </div>
        </div>
      )}

      {campaigns.length === 0 ? (
        <p className="text-xs text-[#595959]">
          Save a campaign first to generate first-party tracking links, QR codes, and confirmed
          redemption records.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Create Tracking Link Form */}
          <form onSubmit={handleCreateLink} className="space-y-3 lg:col-span-7" noValidate>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#171717]">
              <Link2 className="h-4 w-4 text-[#166534]" aria-hidden="true" />
              Create campaign promo link &amp; QR code
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="trk-camp" className="block text-xs font-medium text-[#171717]">
                  Campaign
                </label>
                <select
                  id="trk-camp"
                  value={effectiveLinkCamp}
                  onChange={(e) => setLinkCampaignId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-xs text-[#171717]"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="trk-channel" className="block text-xs font-medium text-[#171717]">
                  Channel placement
                </label>
                <select
                  id="trk-channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-xs text-[#171717]"
                >
                  <option value="Instagram Bio">Instagram Bio</option>
                  <option value="WhatsApp Broadcast">WhatsApp Broadcast</option>
                  <option value="In-Store QR Poster">In-Store QR Poster</option>
                  <option value="Facebook Post">Facebook Post</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="trk-headline" className="block text-xs font-medium text-[#171717]">
                Public promotional headline
              </label>
              <Input
                id="trk-headline"
                placeholder="e.g., 10% Off Weekday Afternoon Cold Coffee (2 PM – 6 PM)"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="trk-cta-type" className="block text-xs font-medium text-[#171717]">
                  CTA action type
                </label>
                <select
                  id="trk-cta-type"
                  value={ctaType}
                  onChange={(e) => setCtaType(e.target.value as CtaType)}
                  className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 text-xs text-[#171717]"
                >
                  <option value="whatsapp">WhatsApp chat</option>
                  <option value="call">Phone call</option>
                  <option value="visit">In-store walk-in</option>
                  <option value="website">Website link</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="trk-cta-label" className="block text-xs font-medium text-[#171717]">
                  CTA button text
                </label>
                <Input
                  id="trk-cta-label"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="trk-code" className="block text-xs font-medium text-[#171717]">
                  Promo code (optional)
                </label>
                <Input
                  id="trk-code"
                  placeholder="BREW10"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="trk-dest" className="block text-xs font-medium text-[#171717]">
                  Destination URL (optional https:// or tel:)
                </label>
                <Input
                  id="trk-dest"
                  placeholder="https://wa.me/919999999999"
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="trk-desc" className="block text-xs font-medium text-[#171717]">
                  Short offer note (optional)
                </label>
                <Input
                  id="trk-desc"
                  placeholder="Valid on takeaway & dine-in orders"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>

            <Button type="submit" size="sm" disabled={creatingLink}>
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              {creatingLink ? "Creating link..." : "Create tracking link & QR"}
            </Button>
          </form>

          {/* Active QR Preview */}
          <div className="space-y-3 lg:col-span-5">
            <h3 className="text-sm font-semibold text-[#171717]">Active QR code preview</h3>
            {activeQr ? (
              <QrCodeCard
                url={`${window.location.origin}/p/${activeQr.slug}`}
                label={activeQr.headline}
                slug={activeQr.slug}
              />
            ) : (
              <div className="flex h-48 items-center justify-center rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FB] p-4 text-center text-xs text-[#595959]">
                Create a campaign tracking link on the left to generate a downloadable SVG QR code
                and public promotional landing page.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Existing Tracking Links Table */}
      {funnel && funnel.links.length > 0 && (
        <div className="overflow-x-auto border-t border-[#E5E7EB] pt-4">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#595959]">
                <th className="py-2 pr-2">Headline &amp; slug</th>
                <th className="px-2 py-2">Channel</th>
                <th className="px-2 py-2 text-right">Visits</th>
                <th className="px-2 py-2 text-right">CTA clicks</th>
                <th className="px-2 py-2 text-right">Inquiries</th>
                <th className="px-2 py-2 text-right">Confirmed sales</th>
                <th className="px-2 py-2">Status</th>
                <th className="py-2 pl-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {funnel.links.map((lnk) => (
                <tr key={lnk.id}>
                  <td className="py-2.5 pr-2">
                    <p className="font-medium text-[#171717]">{lnk.headline}</p>
                    <p className="font-mono text-[11px] text-[#595959]">/p/{lnk.slug}</p>
                  </td>
                  <td className="px-2 py-2.5 text-[#525252]">{lnk.channel}</td>
                  <td className="px-2 py-2.5 text-right">{lnk.page_visits}</td>
                  <td className="px-2 py-2.5 text-right">{lnk.cta_clicks}</td>
                  <td className="px-2 py-2.5 text-right">{lnk.inquiry_intents}</td>
                  <td className="px-2 py-2.5 text-right font-semibold text-[#166534]">
                    {lnk.confirmed_redemptions}
                  </td>
                  <td className="px-2 py-2.5">
                    <StatusBadge tone={lnk.is_active ? "accent" : "neutral"}>
                      {lnk.is_active ? "Active" : "Paused"}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedQrLink(lnk)}
                      >
                        QR
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggleLink(lnk)}
                      >
                        {lnk.is_active ? "Pause" : "Resume"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete link ${lnk.slug}`}
                        onClick={() => void handleDeleteLink(lnk)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Owner-Confirmed Redemption Form */}
      {campaigns.length > 0 && (
        <form
          onSubmit={handleConfirmRedemption}
          className="space-y-3 border-t border-[#E5E7EB] pt-5"
          noValidate
        >
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#171717]">
              <ReceiptIndianRupee className="h-4 w-4 text-[#166534]" aria-hidden="true" />
              Confirm completed sale / offer redemption
            </h3>
            <p className="text-xs text-[#595959]">
              Log an actual completed purchase after a customer redeems a promo code or buys at
              checkout. Never auto-counted from CTA clicks.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1">
              <label htmlFor="red-camp" className="block text-xs font-medium text-[#171717]">
                Campaign
              </label>
              <select
                id="red-camp"
                value={effectiveRedCamp}
                onChange={(e) => setRedCampaignId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#171717]"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="red-link" className="block text-xs font-medium text-[#171717]">
                Tracking link (optional)
              </label>
              <select
                id="red-link"
                value={redLinkId}
                onChange={(e) => setRedLinkId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#171717]"
              >
                <option value="">Direct / Walk-in</option>
                {(funnel?.links ?? []).map((lnk) => (
                  <option key={lnk.id} value={lnk.id}>
                    /p/{lnk.slug}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="red-prod" className="block text-xs font-medium text-[#171717]">
                Product (optional)
              </label>
              <select
                id="red-prod"
                value={redProductId}
                onChange={(e) => setRedProductId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#171717]"
              >
                <option value="">Unspecified</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="red-qty" className="block text-xs font-medium text-[#171717]">
                Quantity
              </label>
              <Input
                id="red-qty"
                inputMode="numeric"
                value={redQuantity}
                onChange={(e) => setRedQuantity(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="red-amt" className="block text-xs font-medium text-[#171717]">
                Sale amount (₹)
              </label>
              <Input
                id="red-amt"
                inputMode="decimal"
                placeholder="108.00"
                value={redAmountInr}
                onChange={(e) => setRedAmountInr(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="red-code" className="block text-xs font-medium text-[#171717]">
                Code / receipt ref
              </label>
              <Input
                id="red-code"
                placeholder="BREW10"
                value={redCode}
                onChange={(e) => setRedCode(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <label htmlFor="red-notes" className="block text-xs font-medium text-[#171717]">
                Notes (optional)
              </label>
              <Input
                id="red-notes"
                placeholder="e.g., Counter pickup paid via UPI"
                value={redNotes}
                onChange={(e) => setRedNotes(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" disabled={savingRedemption}>
              {savingRedemption ? "Confirming..." : "Confirm completed redemption"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
