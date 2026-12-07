import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Info, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { WorkspaceGuardCard } from "@/components/WorkspaceGuardCard";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { ApiRequestError } from "@/services/apiClient";
import { listCustomerSegments } from "@/services/marketingApi";
import type { CustomerSegmentRecord } from "@/types/api";

export function CustomerInsightsPage() {
  const { accessToken, notifySessionExpired } = useAuth();
  const { activeBusiness } = useBusiness();
  const [segments, setSegments] = useState<CustomerSegmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken || !activeBusiness) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listCustomerSegments(accessToken, activeBusiness.id, controller.signal)
      .then((rows) => {
        setSegments(rows);
        setLoading(false);
      })
      .catch(async (err: unknown) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError && err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setError(err instanceof Error ? err.message : "Unable to load customer segments.");
      });
    return () => controller.abort();
  }, [accessToken, activeBusiness, notifySessionExpired]);

  if (!activeBusiness) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
          Customer insights
        </h1>
        <WorkspaceGuardCard moduleName="Customer segmentation" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
            Customer insights
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            Potential customer groups for {activeBusiness.name} with recommended outreach channels.
          </p>
        </div>

        <Link to="/campaigns">
          <Button variant="primary" size="sm">
            Generate via campaign planner
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <div className="flex items-start gap-2.5 rounded-md border border-[#E5E7EB] bg-white px-4 py-3 text-xs text-[#525252]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#166534]" />
        <span>
          <strong>Transparency note:</strong> Segments below are AI-inferred or rule-based audience
          hypotheses derived from your business profile and product catalog—not verified census or
          third-party survey research. Validate responsiveness using recorded campaign analytics.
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

      {loading ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#737373]">
          Loading customer segments...
        </div>
      ) : segments.length === 0 ? (
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-10 text-center">
          <Users className="mx-auto h-7 w-7 text-[#737373]" />
          <h2 className="mt-3 text-base font-semibold text-[#171717]">
            No customer groups saved yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#737373]">
            Generate and save a campaign plan to automatically populate tailored local customer
            segments for {activeBusiness.name}.
          </p>
          <div className="mt-4">
            <Link to="/campaigns">
              <Button variant="secondary" size="sm">
                Go to Campaigns
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {segments.map((seg) => (
            <article
              key={seg.id}
              className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-[#171717]">{seg.name}</h2>
                <StatusBadge tone={seg.source === "ai_inferred" ? "accent" : "neutral"}>
                  {seg.source === "ai_inferred"
                    ? "AI-inferred hypothesis"
                    : seg.source === "user_provided"
                      ? "Owner provided"
                      : "Rule-based hypothesis"}
                </StatusBadge>
              </div>

              {seg.description && (
                <p className="text-xs leading-5 text-[#525252]">{seg.description}</p>
              )}

              <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3 text-xs space-y-1.5">
                <p>
                  <span className="font-semibold text-[#171717]">Customer needs: </span>
                  <span className="text-[#525252]">{seg.customer_needs}</span>
                </p>
                <p>
                  <span className="font-semibold text-[#171717]">Targeting rationale: </span>
                  <span className="text-[#525252]">{seg.rationale}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-medium text-[#737373]">
                  Recommended channels:
                </span>
                {seg.recommended_channels.map((ch) => (
                  <StatusBadge key={ch} tone="accent">
                    {ch}
                  </StatusBadge>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
