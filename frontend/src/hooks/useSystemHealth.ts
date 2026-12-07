import { useEffect, useState } from "react";
import { fetchHealth } from "@/services/apiClient";
import type { HealthPayload } from "@/types/api";

export function useSystemHealth() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchHealth(controller.signal)
      .then((data) => {
        setHealth(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to connect to the MarketMate API server.",
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return { health, loading, error };
}
