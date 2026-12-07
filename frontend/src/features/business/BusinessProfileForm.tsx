import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/features/auth/AuthContext";
import { formatInrFromPaise, paiseToInrInput, parseInrToPaise } from "@/lib/utils";
import { ApiRequestError } from "@/services/apiClient";
import { createBusiness, updateBusiness } from "@/services/businessApi";
import type { BusinessRecord, SupportedLanguage } from "@/types/api";

const INDUSTRY_OPTIONS = [
  "Café & Bakery",
  "Restaurant & Cloud Kitchen",
  "Clothing & Boutique",
  "Salon & Wellness",
  "Local Retail Shop",
  "Home-based Business",
  "Local Service Provider",
  "Other",
];

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  hi: "Hindi (हिन्दी)",
  mr: "Marathi (मराठी)",
};

interface BusinessProfileFormProps {
  existingBusiness: BusinessRecord | null;
  onSaved: (business: BusinessRecord) => void;
  onCancelCreateNew?: () => void;
}

export function BusinessProfileForm({
  existingBusiness,
  onSaved,
  onCancelCreateNew,
}: BusinessProfileFormProps) {
  const { accessToken, notifySessionExpired } = useAuth();

  const [name, setName] = useState(existingBusiness?.name ?? "");
  const [industry, setIndustry] = useState(
    existingBusiness?.industry ?? INDUSTRY_OPTIONS[0],
  );
  const [location, setLocation] = useState(existingBusiness?.location ?? "");
  const [targetGeography, setTargetGeography] = useState(
    existingBusiness?.target_geography ?? "",
  );
  const [businessGoal, setBusinessGoal] = useState(
    existingBusiness?.business_goal ?? "",
  );
  const [budgetInr, setBudgetInr] = useState(
    existingBusiness ? paiseToInrInput(existingBusiness.marketing_budget_paise) : "5000",
  );
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    existingBusiness?.preferred_language ?? "en",
  );
  const [description, setDescription] = useState(existingBusiness?.description ?? "");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setName(existingBusiness?.name ?? "");
    setIndustry(existingBusiness?.industry ?? INDUSTRY_OPTIONS[0]);
    setLocation(existingBusiness?.location ?? "");
    setTargetGeography(existingBusiness?.target_geography ?? "");
    setBusinessGoal(existingBusiness?.business_goal ?? "");
    setBudgetInr(
      existingBusiness ? paiseToInrInput(existingBusiness.marketing_budget_paise) : "5000",
    );
    setPreferredLanguage(existingBusiness?.preferred_language ?? "en");
    setDescription(existingBusiness?.description ?? "");
    setError(null);
  }, [existingBusiness]);

  const parsedBudgetPaise = parseInrToPaise(budgetInr);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSavedNotice(null);

    if (!accessToken) {
      setError("Please sign in to save your business profile.");
      return;
    }

    const trimmedName = name.trim();
    const trimmedIndustry = industry.trim();

    if (!trimmedName) {
      setError("Please enter your business name.");
      return;
    }
    if (!trimmedIndustry) {
      setError("Please select or enter an industry.");
      return;
    }
    if (parsedBudgetPaise === null) {
      setError(
        "Enter a valid non-negative monthly marketing budget in INR (up to 2 decimal places).",
      );
      return;
    }

    const payload = {
      name: trimmedName,
      industry: trimmedIndustry,
      description: description.trim(),
      location: location.trim(),
      target_geography: targetGeography.trim(),
      business_goal: businessGoal.trim(),
      marketing_budget_paise: parsedBudgetPaise,
      preferred_language: preferredLanguage,
    };

    setSubmitting(true);
    try {
      const saved = existingBusiness
        ? await updateBusiness(accessToken, existingBusiness.id, payload)
        : await createBusiness(accessToken, payload);

      setSubmitting(false);
      setSavedNotice(
        existingBusiness
          ? "Business profile updated."
          : "Business workspace created. Add your products below.",
      );
      onSaved(saved);
    } catch (err: unknown) {
      setSubmitting(false);
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setError(err.message);
        return;
      }
      setError("Could not save business profile. Please check your connection and try again.");
    }
  };

  return (
    <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
      <div className="border-b border-[#E5E7EB] pb-4">
        <h2 className="text-base font-semibold text-[#171717]">
          {existingBusiness ? "Business details" : "Set up your business profile"}
        </h2>
        <p className="mt-0.5 text-xs text-[#737373]">
          {existingBusiness
            ? "Keep your location, monthly marketing budget, and language defaults accurate across campaigns."
            : "Tell MarketMate about your shop or service so campaigns, content, and discounts match your business."}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-3.5 py-2.5 text-xs text-[#166534]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="biz-name" className="block text-xs font-medium text-[#171717]">
              Business name <span className="text-[#B91C1C]">*</span>
            </label>
            <Input
              id="biz-name"
              placeholder="e.g. Kothrud Chai & Bakehouse"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="biz-industry" className="block text-xs font-medium text-[#171717]">
              Industry <span className="text-[#B91C1C]">*</span>
            </label>
            <select
              id="biz-industry"
              value={
                INDUSTRY_OPTIONS.includes(industry) ? industry : "Other"
              }
              onChange={(e) => setIndustry(e.target.value)}
              className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm text-[#171717] focus:border-[#166534] focus:outline-none"
            >
              {INDUSTRY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="biz-location" className="block text-xs font-medium text-[#171717]">
              Business location
            </label>
            <Input
              id="biz-location"
              placeholder="e.g. Kothrud, Pune, Maharashtra"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={160}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="biz-target-geo" className="block text-xs font-medium text-[#171717]">
              Target customer area
            </label>
            <Input
              id="biz-target-geo"
              placeholder="e.g. Within 5 km of Kothrud & Karve Nagar"
              value={targetGeography}
              onChange={(e) => setTargetGeography(e.target.value)}
              maxLength={160}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="biz-budget" className="block text-xs font-medium text-[#171717]">
              Default monthly marketing budget (INR)
            </label>
            <Input
              id="biz-budget"
              inputMode="decimal"
              placeholder="5000"
              value={budgetInr}
              onChange={(e) => setBudgetInr(e.target.value)}
            />
            <p className="text-[11px] text-[#737373] tabular-nums">
              {parsedBudgetPaise !== null
                ? `Stored accurately as ${formatInrFromPaise(parsedBudgetPaise)} (${parsedBudgetPaise.toLocaleString("en-IN")} paise)`
                : "Enter a non-negative amount in rupees (e.g. 5000 or 2500.50)"}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="biz-language" className="block text-xs font-medium text-[#171717]">
              Preferred content language
            </label>
            <select
              id="biz-language"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
              className="flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm text-[#171717] focus:border-[#166534] focus:outline-none"
            >
              {(Object.keys(LANGUAGE_LABELS) as SupportedLanguage[]).map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="biz-goal" className="block text-xs font-medium text-[#171717]">
            Primary marketing goal
          </label>
          <Input
            id="biz-goal"
            placeholder="e.g. Increase weekday afternoon walk-ins and repeat WhatsApp combo orders"
            value={businessGoal}
            onChange={(e) => setBusinessGoal(e.target.value)}
            maxLength={300}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="biz-description" className="block text-xs font-medium text-[#171717]">
            Business description & specialties
          </label>
          <textarea
            id="biz-description"
            rows={3}
            placeholder="Briefly describe what you sell, what makes your shop trusted locally, and your typical customer."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            className="w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#171717] placeholder:text-[#A3A3A3] focus:border-[#166534] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5E7EB] pt-4">
          {onCancelCreateNew && (
            <Button
              type="button"
              variant="secondary"
              onClick={onCancelCreateNew}
              disabled={submitting}
            >
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : existingBusiness
                ? "Save business profile"
                : "Create business profile"}
          </Button>
        </div>
      </form>
    </section>
  );
}
