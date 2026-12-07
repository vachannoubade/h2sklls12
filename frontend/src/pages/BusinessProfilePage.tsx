import { useState } from "react";
import { AlertTriangle, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { BusinessProfileForm } from "@/features/business/BusinessProfileForm";
import { useBusiness } from "@/features/business/BusinessContext";
import { ProductCatalogSection } from "@/features/business/ProductCatalogSection";

export function BusinessProfilePage() {
  const {
    activeBusiness,
    loading,
    error,
    migrationRequired,
    refreshBusinesses,
    upsertBusiness,
  } = useBusiness();
  const [creatingAdditional, setCreatingAdditional] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
            Business profile
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            Manage your business identity, INR marketing budget, and product catalog.
          </p>
        </div>

        {activeBusiness && !creatingAdditional && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCreatingAdditional(true)}
          >
            <Plus className="h-4 w-4" />
            New business workspace
          </Button>
        )}
      </div>

      {migrationRequired && (
        <section
          role="alert"
          className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-5 text-[#92400E]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-2 text-sm">
              <h2 className="font-semibold">Supabase SQL migrations required</h2>
              <p className="text-xs leading-5">
                Your Supabase project is connected, but the PostgreSQL tables and Row Level Security
                policies have not been executed yet. Open the Supabase SQL Editor for project{" "}
                <code className="font-mono font-semibold">kqfcinsdtruxbtnyepwf</code> and run these
                three files in order:
              </p>
              <ol className="list-decimal pl-5 text-xs font-mono space-y-1">
                <li>supabase/migrations/0001_initial_schema.sql</li>
                <li>supabase/migrations/0002_rls_and_grants.sql</li>
                <li>supabase/migrations/0003_atomic_campaign_bundle.sql</li>
              </ol>
              <div className="pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void refreshBusinesses()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry database connection
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {!migrationRequired && error && (
        <div
          role="alert"
          className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {loading && !activeBusiness ? (
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#737373]">
          Loading business workspace...
        </div>
      ) : (
        <>
          <BusinessProfileForm
            existingBusiness={creatingAdditional ? null : activeBusiness}
            onSaved={(saved) => {
              setCreatingAdditional(false);
              upsertBusiness(saved);
            }}
            onCancelCreateNew={
              creatingAdditional ? () => setCreatingAdditional(false) : undefined
            }
          />

          {activeBusiness && !creatingAdditional && (
            <ProductCatalogSection
              businessId={activeBusiness.id}
              businessName={activeBusiness.name}
            />
          )}
        </>
      )}
    </div>
  );
}
