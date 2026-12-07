import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccessibleChartTable } from "@/components/AccessibleChartTable";
import { cn, formatInrFromPaise, paiseToInrInput, parseInrToPaise } from "@/lib/utils";
import { PublicDemoPage } from "@/pages/PublicDemoPage";
import { PublicPromoPage } from "@/pages/PublicPromoPage";
import { ApiRequestError, apiRequest } from "@/services/apiClient";
import type { PublicDemoWorkspace, PublicPromoPage as PublicPromoData } from "@/types/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Money & className utilities", () => {
  it("parses INR strings to exact integer paise and rejects invalid formats", () => {
    expect(parseInrToPaise("120")).toBe(12000);
    expect(parseInrToPaise("₹1,250.50")).toBe(125050);
    expect(parseInrToPaise("0.05")).toBe(5);
    expect(parseInrToPaise("0")).toBe(0);
    expect(parseInrToPaise("")).toBeNull();
    expect(parseInrToPaise("-50")).toBeNull();
    expect(parseInrToPaise("12.345")).toBeNull();
    expect(parseInrToPaise("abc")).toBeNull();
    expect(parseInrToPaise("99999999999999")).toBeNull();
  });

  it("formats paise to INR display and form input strings", () => {
    expect(formatInrFromPaise(10800)).toContain("108.00");
    expect(paiseToInrInput(12000)).toBe("120");
    expect(paiseToInrInput(12050)).toBe("120.50");
    expect(paiseToInrInput(-10)).toBe("0");
    expect(cn("px-2", undefined, "px-4")).toBe("px-4");
  });
});

describe("AccessibleChartTable", () => {
  it("exposes screen-reader summary and toggles tabular data accessibly", () => {
    render(
      <AccessibleChartTable
        caption="Platform revenue"
        summaryText="Instagram earned ₹900 across 12 conversions."
        rows={[{ platform: "Instagram", revenue: "₹900.00" }]}
        columns={[
          { header: "Platform", render: (r) => r.platform },
          { header: "Revenue", align: "right", render: (r) => r.revenue },
        ]}
      />,
    );

    expect(screen.getByText(/Instagram earned/)).toBeTruthy();
    const toggle = screen.getByRole("button", { name: /view data table/i });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("table")).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Instagram")).toBeTruthy();
    expect(screen.getByText("₹900.00")).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("apiRequest client", () => {
  it("attaches bearer token, parses ok envelope, and surfaces typed errors", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, data: { ping: "pong" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const okData = await apiRequest<{ ping: string }>("/test", {
      method: "POST",
      token: "tok-123",
      body: { hello: 1 },
    });
    expect(okData.ping).toBe("pong");
    const callInit = fetchMock.mock.calls[0]?.[1];
    expect((callInit?.headers as Record<string, string>)["Authorization"]).toBe("Bearer tok-123");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Missing item" } }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      ),
    );
    await expect(apiRequest("/missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Missing item",
      status: 404,
    });

    fetchMock.mockResolvedValueOnce(new Response("not-json", { status: 502 }));
    await expect(apiRequest("/bad")).rejects.toBeInstanceOf(ApiRequestError);
  });
});

describe("PublicPromoPage", () => {
  const samplePromo: PublicPromoData = {
    slug: "monsoon-cafe-offer",
    channel: "whatsapp",
    headline: "Flat 10% off Cold Coffee (350ml)",
    description: "Valid weekdays 2 PM to 6 PM.",
    cta_label: "Claim on WhatsApp",
    cta_type: "whatsapp",
    destination_url: "https://wa.me/919999999999",
    promo_code: "MONSOON10",
    expires_at: null,
    business_name: "Monsoon Brew Cafe",
    business_industry: "Cafe",
    business_location: "Pune",
    campaign_name: "Monsoon Cold Coffee Rush",
    offer: {
      offer_type: "percentage_discount",
      original_price_paise: 12000,
      discount_basis_points: 1000,
      final_price_paise: 10800,
      product_name: "Cold Coffee (350ml)",
    },
    is_demo: false,
  };

  it("loads promo details, logs page_visit, and records CTA interaction", async () => {
    vi.spyOn(window, "open").mockImplementation(() => null);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/public/promo/monsoon-cafe-offer")) {
        return new Response(JSON.stringify({ ok: true, data: samplePromo }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/public/promo/monsoon-cafe-offer/events")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: { recorded: true, deduplicated: false, event_type: "cta_click", note: "Logged." },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Not found" } }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );
    });

    render(
      <MemoryRouter initialEntries={["/p/monsoon-cafe-offer"]}>
        <Routes>
          <Route path="/p/:slug" element={<PublicPromoPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Flat 10% off Cold Coffee (350ml)")).toBeTruthy();
    });
    expect(screen.getByText("MONSOON10")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /claim on whatsapp/i }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/events"))).toBe(true);
    });
  });

  it("renders a clean error state for unknown promotional slugs", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Offer not found." } }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <MemoryRouter initialEntries={["/p/does-not-exist"]}>
        <Routes>
          <Route path="/p/:slug" element={<PublicPromoPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Offer not found/i)).toBeTruthy();
    });
  });
});

describe("PublicDemoPage", () => {
  const sampleDemo: PublicDemoWorkspace = {
    is_demo: true,
    data_source: "demo",
    notice: "Explicitly labeled sample demo workspace.",
    business: {
      id: "demo-biz-1",
      name: "Monsoon Brew Cafe",
      industry: "Cafe",
      location: "Pune",
      target_geography: "Kothrud & FC Road",
      business_goal: "Increase weekday afternoon footfall",
      preferred_language: "en",
    },
    products: [
      {
        id: "demo-prod-1",
        name: "Cold Coffee (350ml)",
        category: "Beverages",
        selling_price_paise: 12000,
        variable_cost_paise: 4500,
      },
    ],
    promo_page: {
      slug: "demo-monsoon-cold-coffee",
      channel: "whatsapp",
      headline: "Flat 10% off Cold Coffee",
      description: "Valid 2 PM to 6 PM.",
      cta_label: "Show code at counter",
      cta_type: "visit",
      destination_url: "",
      promo_code: "MONSOON10",
      expires_at: null,
      business_name: "Monsoon Brew Cafe",
      business_industry: "Cafe",
      business_location: "Pune",
      campaign_name: "Monsoon Afternoon Rush",
      offer: {
        offer_type: "percentage_discount",
        original_price_paise: 12000,
        discount_basis_points: 1000,
        final_price_paise: 10800,
        product_name: "Cold Coffee (350ml)",
      },
      is_demo: true,
    },
    sample_funnel: {
      data_source: "demo",
      page_visits: 310,
      cta_clicks: 94,
      inquiry_intents: 32,
      confirmed_redemptions: 45,
      confirmed_revenue_paise: 486000,
      disclosure: "Sample demo funnel.",
    },
    offer_simulation: {
      product_id: "demo-prod-1",
      product_name: "Cold Coffee (350ml)",
      original_price_paise: 12000,
      variable_cost_paise: 4500,
      current_gross_profit_paise: 7500,
      current_gross_margin_pct: 62.5,
      discount_basis_points: 1000,
      discount_pct: 10,
      target_min_margin_basis_points: 2500,
      target_min_margin_pct: 25,
      final_price_paise: 10800,
      gross_profit_after_discount_paise: 6300,
      gross_margin_after_discount_pct: 58.33,
      max_breakeven_discount_basis_points: 6250,
      max_breakeven_discount_pct: 62.5,
      min_safe_offer_price_paise: 6000,
      max_safe_discount_basis_points: 5000,
      max_safe_discount_pct: 50,
      safety_status: "safe",
      is_safe_to_save: true,
      warning_message: null,
      scope_disclaimer: "Unit margin excludes fixed overhead.",
      suggestions: [],
    },
    campaign_economics: {
      original_price_paise: 12000,
      variable_cost_paise: 4500,
      discount_basis_points: 1000,
      offer_price_paise: 10800,
      unit_contribution_paise: 6300,
      unit_contribution_margin_pct: 58.33,
      ad_spend_paise: 200000,
      expected_units_sold: 45,
      gross_revenue_paise: 486000,
      total_variable_cost_paise: 202500,
      total_contribution_paise: 283500,
      net_contribution_profit_paise: 83500,
      break_even_units: 32,
      break_even_revenue_paise: 345600,
      contribution_roas: 2.43,
      profit_status: "profitable",
      explanation: "Campaign covers ad spend after 32 units.",
    },
    analytics: {
      summary: {
        record_count: 14,
        demo_record_count: 14,
        excluded_demo_count: 0,
        duplicate_record_count: 0,
        included_data_sources: ["demo"],
        total_recorded_reach: 12000,
        reach_aggregation: "summed_daily_reach",
        unique_reach_available: false,
        reach_aggregation_note: "Summed daily reach.",
        total_impressions: 15000,
        impressions_record_count: 14,
        impressions_coverage_pct: 100,
        ctr_coverage: "complete",
        total_engagements: 900,
        total_clicks: 360,
        total_conversions: 45,
        total_spend_paise: 200000,
        total_attributed_revenue_paise: 486000,
        engagement_rate_pct: 7.5,
        ctr_pct: 2.4,
        conversion_rate_pct: 12.5,
        conversion_rate_denominator: "clicks",
        cost_per_conversion_paise: 4444,
        roas: 2.43,
      },
      daily_series: [],
      platform_series: [
        {
          platform: "Instagram",
          reach: 7000,
          engagements: 500,
          clicks: 200,
          conversions: 20,
          spend_paise: 120000,
          attributed_revenue_paise: 216000,
          spend_inr: 1200,
          attributed_revenue_inr: 2160,
          cost_per_conversion_paise: 6000,
          roas: 1.8,
        },
      ],
      recommendations: [
        {
          priority: "high",
          supporting_metrics: { roas: 2.43 },
          observation: "WhatsApp converts better than Instagram.",
          suggested_action: "Shift 25% of afternoon spend to WhatsApp.",
          rationale: "Lower CPA and stronger repeat clicks.",
          success_metric: "Achieve blended ROAS >= 2.8x over next 7 days.",
          limitations: "Sample demo dataset only.",
          generation_source: "rule_based",
        },
      ],
    },
  };

  it("renders sample demo workspace, success_metric, and content preview", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/public/demo/workspace")) {
        return new Response(JSON.stringify({ ok: true, data: sampleDemo }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/public/demo/preview-content")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              draft: {
                content_type: "instagram_caption",
                language: "en",
                content_body: "Beat the Pune afternoon heat with 10% off Cold Coffee!",
                call_to_action: "Use MONSOON10 before 6 PM",
                hashtags: ["#PuneCafe"],
              },
              generation_source: "fallback_template",
              source_detail: "Preview template",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/public/demo/campaign-economics")) {
        return new Response(JSON.stringify({ ok: true, data: sampleDemo.campaign_economics }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true, data: sampleDemo.offer_simulation }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(
      <MemoryRouter initialEntries={["/demo"]}>
        <PublicDemoPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Achieve blended ROAS >= 2.8x/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /generate promotional copy/i }));
    await waitFor(() => {
      expect(screen.getByText(/Beat the Pune afternoon heat/i)).toBeTruthy();
    });
  });
});
