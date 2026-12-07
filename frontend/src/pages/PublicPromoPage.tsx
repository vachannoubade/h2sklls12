import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, Copy, ExternalLink, Info, MapPin, MessageSquare, Tag } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatInrFromPaise } from "@/lib/utils";
import { fetchPublicPromoPage, recordPublicPromoEvent } from "@/services/marketingApi";
import type { PublicPromoPage as PublicPromoPageData } from "@/types/api";

function getOrCreateVisitorSessionId(): string {
  const key = "marketmate_visitor_session";
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "")
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `sess_${Date.now()}`;
  }
}

export function PublicPromoPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [page, setPage] = useState<PublicPromoPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [interactionNote, setInteractionNote] = useState<string | null>(null);
  const [submittingEvent, setSubmittingEvent] = useState(false);
  const visitLoggedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setError("Promotional link is missing.");
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchPublicPromoPage(slug, controller.signal)
      .then((data) => {
        setPage(data);
        setLoading(false);
        if (visitLoggedRef.current !== data.slug) {
          visitLoggedRef.current = data.slug;
          void recordPublicPromoEvent(data.slug, {
            event_type: "page_visit",
            visitor_session_id: getOrCreateVisitorSessionId(),
            referrer_domain: document.referrer || "",
          }).catch(() => {
            // Non-blocking first-party telemetry.
          });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "This promotional offer could not be found.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [slug]);

  const handleCopyPromoCode = async () => {
    if (!page?.promo_code) return;
    try {
      await navigator.clipboard.writeText(page.promo_code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be blocked.
    }
  };

  const handlePrimaryCta = async () => {
    if (!page || submittingEvent) return;
    setSubmittingEvent(true);
    try {
      const res = await recordPublicPromoEvent(page.slug, {
        event_type: "cta_click",
        visitor_session_id: getOrCreateVisitorSessionId(),
        referrer_domain: document.referrer || "",
      });
      setInteractionNote(res.note);
    } catch {
      setInteractionNote("Action noted.");
    } finally {
      setSubmittingEvent(false);
    }

    if (page.destination_url) {
      if (page.destination_url.startsWith("tel:")) {
        window.location.href = page.destination_url;
      } else if (page.destination_url.startsWith("https://")) {
        window.open(page.destination_url, "_blank", "noopener,noreferrer");
      }
    }
  };

  const handleInquiryIntent = async () => {
    if (!page || submittingEvent) return;
    setSubmittingEvent(true);
    try {
      const res = await recordPublicPromoEvent(page.slug, {
        event_type: "inquiry_intent",
        visitor_session_id: getOrCreateVisitorSessionId(),
        referrer_domain: document.referrer || "",
      });
      setInteractionNote(
        `${res.note} Present promo code ${page.promo_code || "at checkout"} so the shop owner can confirm your redemption.`,
      );
    } catch {
      setInteractionNote("Could not log inquiry right now.");
    } finally {
      setSubmittingEvent(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#171717]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#166534] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <header className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-14 max-w-[680px] items-center justify-between px-4">
          <Link to="/">
            <BrandMark />
          </Link>
          <Link to="/demo" className="text-xs font-medium text-[#166534] hover:underline">
            Explore MarketMate AI
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[680px] px-4 py-8 sm:py-12">
        {loading ? (
          <div
            role="status"
            className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#595959]"
          >
            Loading promotional offer...
          </div>
        ) : error || !page ? (
          <section className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center space-y-3">
            <h1 className="text-lg font-semibold text-[#171717]">Offer unavailable</h1>
            <p className="text-sm text-[#595959]">
              {error ?? "This promotional link has expired or does not exist."}
            </p>
            <div className="pt-2">
              <Link to="/">
                <Button variant="secondary" size="sm">
                  Back to MarketMate AI
                </Button>
              </Link>
            </div>
          </section>
        ) : (
          <article className="rounded-lg border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-6">
            {page.is_demo && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-3.5 py-2.5 text-xs text-[#92400E]"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Sample Demo Promotion:</strong> This public page demonstrates
                  MarketMate&apos;s first-party QR landing page experience using fictional café data.
                </span>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="accent">{page.business_industry}</StatusBadge>
                <StatusBadge tone="neutral">{page.channel}</StatusBadge>
              </div>
              <p className="text-sm font-semibold text-[#166534]">{page.business_name}</p>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
                {page.headline}
              </h1>
              {page.business_location && (
                <p className="inline-flex items-center gap-1.5 text-xs text-[#595959]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {page.business_location}
                </p>
              )}
            </div>

            {page.description && (
              <p className="text-sm leading-6 text-[#525252]">{page.description}</p>
            )}

            {page.offer && (
              <div className="rounded-md border border-[#C6DFCA] bg-[#EAF2EB] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#166534]">
                    {page.offer.product_name || "Featured offer"}
                  </p>
                  <p className="mt-0.5 text-xl font-semibold text-[#171717] tabular-nums">
                    {formatInrFromPaise(page.offer.final_price_paise)}{" "}
                    <span className="text-sm font-normal text-[#595959] line-through">
                      {formatInrFromPaise(page.offer.original_price_paise)}
                    </span>
                  </p>
                </div>
                <StatusBadge tone="accent">
                  {(page.offer.discount_basis_points / 100).toFixed(0)}% OFF
                </StatusBadge>
              </div>
            )}

            {page.promo_code && (
              <div className="flex items-center justify-between rounded-md border border-dashed border-[#166534] bg-[#F8F9FB] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] text-[#595959]">Promo code (show at store or chat)</p>
                    <p className="font-mono text-base font-semibold tracking-wider text-[#171717]">
                      {page.promo_code}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyPromoCode()}
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedCode ? "Copied" : "Copy code"}
                </Button>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                type="button"
                size="md"
                className="flex-1"
                disabled={submittingEvent}
                onClick={() => void handlePrimaryCta()}
              >
                {page.cta_label}
                {page.destination_url && <ExternalLink className="h-4 w-4" aria-hidden="true" />}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={submittingEvent}
                onClick={() => void handleInquiryIntent()}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                I&apos;m interested
              </Button>
            </div>

            {interactionNote && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-3.5 py-2.5 text-xs text-[#166534]"
              >
                {interactionNote}
              </div>
            )}

            <p className="border-t border-[#E5E7EB] pt-4 text-[11px] leading-5 text-[#595959]">
              Privacy & attribution notice: MarketMate records anonymous visit and CTA interest
              counts without collecting your personal phone number or email. Completed purchases are
              recorded only when confirmed by the business at checkout or pickup.
            </p>
          </article>
        )}
      </main>
    </div>
  );
}
