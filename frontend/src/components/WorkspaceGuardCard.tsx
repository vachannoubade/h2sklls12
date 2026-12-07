import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Building2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useBusiness } from "@/features/business/BusinessContext";

export function WorkspaceGuardCard({ moduleName }: { moduleName: string }) {
  const { migrationRequired, refreshBusinesses } = useBusiness();

  if (migrationRequired) {
    return (
      <section
        role="alert"
        className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-5 text-[#92400E]"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-2 text-sm">
            <h2 className="font-semibold">Supabase SQL migrations required</h2>
            <p className="text-xs leading-5">
              Execute <code className="font-mono">supabase/migrations/0001_initial_schema.sql</code>,{" "}
              <code className="font-mono">0002_rls_and_grants.sql</code> and{" "}
              <code className="font-mono">0003_atomic_campaign_bundle.sql</code> in the Supabase SQL
              Editor for project{" "}
              <code className="font-mono font-semibold">kqfcinsdtruxbtnyepwf</code> to unlock{" "}
              {moduleName}.
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void refreshBusinesses()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry connection
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center">
      <Building2 className="mx-auto h-7 w-7 text-[#737373]" />
      <h2 className="mt-3 text-base font-semibold text-[#171717]">
        Create your business profile first
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-[#737373]">
        {moduleName} uses your real business details, target geography, and product catalog so
        recommendations and pricing stay grounded.
      </p>
      <div className="mt-5">
        <Link to="/business-profile">
          <Button variant="primary" size="md">
            Set up business profile
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </section>
  );
}
