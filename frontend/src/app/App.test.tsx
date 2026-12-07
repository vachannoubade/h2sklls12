import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "@/app/App";
import { formatInrFromPaise } from "@/lib/utils";

describe("Stage 00 frontend foundation", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            status: "ok",
            service: "MarketMate AI",
            version: "0.1.0-stage00",
            environment: "test",
            stage: "stage_00",
            python_version: "3.14.6",
            uptime_seconds: 1.5,
            supabase: {
              configured: false,
              auth_verification_mode: "unconfigured",
              live_connectivity: "unconfigured",
              detail: "Credentials pending.",
            },
            ai: {
              configured: false,
              provider: "gemini",
              model: "gemini-2.5-flash",
              mode: "fallback_only",
              detail: "No AI key configured.",
            },
          },
          meta: {
            request_id: "test-req-1",
            timestamp: "2026-12-07T08:00:00Z",
          },
        }),
      }),
    );
  });

  it("formats integer paise into Indian Rupees", () => {
    expect(formatInrFromPaise(125050)).toBe("₹1,250.50");
    expect(formatInrFromPaise(0)).toBe("₹0.00");
  });

  it("renders the application shell and honest empty overview state", async () => {
    render(<App />);

    expect(await screen.findByText("Welcome to MarketMate AI")).toBeInTheDocument();
    expect(screen.getByText("Business profile")).toBeInTheDocument();
    expect(screen.getByText("Campaigns")).toBeInTheDocument();
    expect(screen.getByText("Smart offers")).toBeInTheDocument();
    expect(await screen.findByText("Python 3.14.6")).toBeInTheDocument();
  });
});
