import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "@/app/App";
import { supabaseClient } from "@/lib/supabase";
import { formatInrFromPaise, paiseToInrInput, parseInrToPaise } from "@/lib/utils";

const MOCK_BUSINESS = {
  id: "11111111-1111-1111-1111-111111111111",
  owner_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  name: "Kothrud Chai & Bakehouse",
  industry: "Café & Bakery",
  description: "Artisanal masala chai and bun maska.",
  location: "Kothrud, Pune",
  target_geography: "5 km around Kothrud",
  business_goal: "Grow weekday afternoon orders",
  marketing_budget_paise: 500000,
  preferred_language: "en" as const,
  created_at: "2026-12-07T08:00:00Z",
  updated_at: "2026-12-07T08:00:00Z",
};

const MOCK_PRODUCT = {
  id: "22222222-2222-2222-2222-222222222222",
  business_id: MOCK_BUSINESS.id,
  name: "Masala Chai Party Flask",
  description: "Serves 5 cups",
  category: "Beverages",
  selling_price_paise: 25000,
  variable_cost_paise: 9500,
  is_active: true,
  unit_gross_profit_paise: 15500,
  unit_gross_margin_pct: 62.0,
  created_at: "2026-12-07T08:05:00Z",
  updated_at: "2026-12-07T08:05:00Z",
};

describe("Stage 01 frontend auth, onboarding, and catalog", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/");
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("converts INR strings to integer paise deterministically without float drift", () => {
    expect(parseInrToPaise("19.99")).toBe(1999);
    expect(parseInrToPaise("1,250.50")).toBe(125050);
    expect(parseInrToPaise("₹5000")).toBe(500000);
    expect(parseInrToPaise("0")).toBe(0);
    expect(parseInrToPaise("-10")).toBeNull();
    expect(parseInrToPaise("12.345")).toBeNull();
    expect(parseInrToPaise("")).toBeNull();
    expect(paiseToInrInput(500000)).toBe("5000");
    expect(paiseToInrInput(125050)).toBe("1250.50");
    expect(formatInrFromPaise(125050)).toBe("₹1,250.50");
  });

  it("renders public landing page at root and protects workspace routes", async () => {
    if (supabaseClient) {
      vi.spyOn(supabaseClient.auth, "getSession").mockResolvedValue({
        data: { session: null },
        error: null,
      });
    }

    render(<App />);
    expect(
      await screen.findByText(/Practical AI marketing that protects your unit profit margins/i),
    ).toBeInTheDocument();
  });

  it("protects workspace routes and redirects unauthenticated users to login", async () => {
    if (supabaseClient) {
      vi.spyOn(supabaseClient.auth, "getSession").mockResolvedValue({
        data: { session: null },
        error: null,
      });
    }

    window.history.pushState({}, "", "/overview");
    render(<App />);

    expect(
      await screen.findByText("Sign in to your workspace", {}, { timeout: 5000 }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText("Please enter both your email address and password."),
    ).toBeInTheDocument();
  });

  it("renders authenticated workspace, business profile, and product catalog", async () => {
    const mockSession = {
      access_token: "mock-jwt-token",
      refresh_token: "mock-refresh",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: "bearer" as const,
      user: {
        id: MOCK_BUSINESS.owner_id,
        email: "owner@punechai.in",
        app_metadata: {},
        user_metadata: {},
        aud: "authenticated",
        created_at: "2026-12-07T08:00:00Z",
      },
    };

    if (supabaseClient) {
      vi.spyOn(supabaseClient.auth, "getSession").mockResolvedValue({
        data: { session: mockSession },
        error: null,
      });
      vi.spyOn(supabaseClient.auth, "onAuthStateChange").mockImplementation((callback) => {
        callback("INITIAL_SESSION", mockSession);
        return {
          data: {
            subscription: {
              id: "sub-1",
              callback,
              unsubscribe: vi.fn(),
            },
          },
        };
      });
    }

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/health")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              data: {
                status: "ok",
                readiness: "degraded",
                readiness_reasons: ["Gemini is not configured; deterministic fallback is active."],
                service: "MarketMate AI",
                version: "0.2.0-stage01",
                environment: "test",
                stage: "stage_07_hardening",
                python_version: "3.14.6",
                uptime_seconds: 2.1,
                supabase: {
                  configured: true,
                  auth_verification_mode: "jwks_asymmetric",
                  live_connectivity: "connected",
                  schema_status: "ready",
                  schema_ready: true,
                  schema_version: "0003",
                  authenticated_crud: "verified",
                  detail: "Connected.",
                },
                ai: {
                  configured: false,
                  provider: "gemini",
                  model: "gemini-2.5-flash",
                  mode: "fallback_only",
                  detail: "Fallback mode.",
                },
              },
              meta: { request_id: "req-1", timestamp: "2026-12-07T08:00:00Z" },
            }),
          };
        }
        if (url.includes("/api/businesses")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              data: [MOCK_BUSINESS],
              meta: { request_id: "req-2", timestamp: "2026-12-07T08:00:00Z" },
            }),
          };
        }
        if (url.includes("/api/products")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              data: [MOCK_PRODUCT],
              meta: { request_id: "req-3", timestamp: "2026-12-07T08:00:00Z" },
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({ ok: false }) };
      }),
    );

    window.history.pushState({}, "", "/business-profile");
    render(<App />);

    expect(await screen.findByDisplayValue("Kothrud Chai & Bakehouse")).toBeInTheDocument();
    expect((await screen.findAllByText("Masala Chai Party Flask")).length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(screen.getAllByText("₹250.00").length).toBeGreaterThan(0);
      expect(screen.getAllByText("₹155.00").length).toBeGreaterThan(0);
    });
  });
});
