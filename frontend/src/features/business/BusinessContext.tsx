import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/features/auth/AuthContext";
import { ApiRequestError } from "@/services/apiClient";
import { listBusinesses } from "@/services/businessApi";
import type { BusinessRecord } from "@/types/api";

const STORAGE_KEY = "marketmate.activeBusinessId";

interface BusinessContextValue {
  businesses: BusinessRecord[];
  activeBusiness: BusinessRecord | null;
  loading: boolean;
  error: string | null;
  migrationRequired: boolean;
  selectBusiness: (businessId: string) => void;
  refreshBusinesses: () => Promise<void>;
  upsertBusiness: (business: BusinessRecord) => void;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { accessToken, user, notifySessionExpired } = useAuth();
  const userId = user?.id ?? null;
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [migrationRequired, setMigrationRequired] = useState<boolean>(false);

  const loadBusinesses = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken || !userId) {
        setBusinesses([]);
        setError(null);
        setMigrationRequired(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const items = await listBusinesses(accessToken, signal);
        setBusinesses(items);
        setMigrationRequired(false);
        setLoading(false);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError) {
          if (err.status === 401) {
            await notifySessionExpired(err.message);
            return;
          }
          if (err.code === "SCHEMA_MIGRATION_REQUIRED") {
            setMigrationRequired(true);
            setError(err.message);
            return;
          }
          setError(err.message);
          return;
        }
        setError("Unable to load your business workspace.");
      }
    },
    [accessToken, userId, notifySessionExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadBusinesses(controller.signal);
    return () => controller.abort();
  }, [loadBusinesses]);

  const selectBusiness = useCallback((businessId: string) => {
    setActiveBusinessId(businessId);
    try {
      window.localStorage.setItem(STORAGE_KEY, businessId);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }, []);

  const upsertBusiness = useCallback(
    (business: BusinessRecord) => {
      setBusinesses((prev) => {
        const exists = prev.some((item) => item.id === business.id);
        if (!exists) {
          return [...prev, business];
        }
        return prev.map((item) => (item.id === business.id ? business : item));
      });
      selectBusiness(business.id);
    },
    [selectBusiness],
  );

  const activeBusiness = useMemo(() => {
    if (businesses.length === 0) return null;
    if (activeBusinessId) {
      const matched = businesses.find((b) => b.id === activeBusinessId);
      if (matched) return matched;
    }
    return businesses[0];
  }, [businesses, activeBusinessId]);

  const refreshBusinesses = useCallback(async () => {
    await loadBusinesses();
  }, [loadBusinesses]);

  return (
    <BusinessContext.Provider
      value={{
        businesses,
        activeBusiness,
        loading,
        error,
        migrationRequired,
        selectBusiness,
        refreshBusinesses,
        upsertBusiness,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness(): BusinessContextValue {
  const ctx = useContext(BusinessContext);
  if (!ctx) {
    throw new Error("useBusiness must be used inside BusinessProvider");
  }
  return ctx;
}
