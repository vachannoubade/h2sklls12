import { Link } from "react-router-dom";
import { ArrowLeft, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface PendingModulePageProps {
  title: string;
  plannedStage: string;
  description: string;
}

export function PendingModulePage({
  title,
  plannedStage,
  description,
}: PendingModulePageProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
              {title}
            </h1>
            <StatusBadge tone="neutral">
              <Clock className="h-3 w-3" />
              Scheduled for {plannedStage}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-[#737373]">
            This module is part of the MarketMate AI roadmap and is intentionally disabled during
            Stage 00 foundation setup.
          </p>
        </div>

        <Link to="/">
          <Button variant="secondary" size="md">
            <ArrowLeft className="h-4 w-4" />
            Back to overview
          </Button>
        </Link>
      </div>

      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
        <h2 className="text-base font-semibold text-[#171717]">Planned functionality</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#525252]">{description}</p>

        <div className="mt-5 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-4 py-3 text-xs text-[#737373]">
          No placeholder data or simulated actions are shown here. Real persistent workflows will
          be enabled in {plannedStage}.
        </div>
      </section>
    </div>
  );
}
