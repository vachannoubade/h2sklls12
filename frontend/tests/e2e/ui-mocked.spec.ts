import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function assertWorkspaceA11y(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(
    serious,
    `${label} serious/critical axe-core violations: ${JSON.stringify(
      serious.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

const SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  "test-results",
  "mocked-ui-screenshots",
);
const SUPABASE_STORAGE_KEY = "sb-kqfcinsdtruxbtnyepwf-auth-token";

const MOCK_BUSINESS = {
  id: "11111111-1111-1111-1111-111111111111",
  owner_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  name: "Monsoon Brew Café (Sample Demo)",
  industry: "Café & Bakery",
  description: "Neighbourhood specialty coffee & iced beverages café.",
  location: "Kothrud, Pune",
  target_geography: "3 km radius around Kothrud",
  business_goal: "Grow afternoon cold coffee walk-ins and WhatsApp takeaway orders",
  marketing_budget_paise: 500000,
  preferred_language: "en",
  created_at: "2026-12-07T08:00:00Z",
  updated_at: "2026-12-07T08:00:00Z",
};

const MOCK_PRODUCTS = [
  {
    id: "22222222-2222-2222-2222-222222222222",
    business_id: MOCK_BUSINESS.id,
    name: "Cold Coffee (Sample)",
    description: "Chilled house-blend arabica cold coffee (350ml)",
    category: "Cold Beverages",
    selling_price_paise: 12000,
    variable_cost_paise: 4500,
    is_active: true,
    unit_gross_profit_paise: 7500,
    unit_gross_margin_pct: 62.5,
    created_at: "2026-12-07T08:05:00Z",
    updated_at: "2026-12-07T08:05:00Z",
  },
];

const MOCK_CAMPAIGNS = [
  {
    id: "44444444-4444-4444-4444-444444444444",
    business_id: MOCK_BUSINESS.id,
    name: "7-Day Cold Coffee Afternoon Drive",
    objective: "Drive weekday 2 PM–6 PM cold coffee orders",
    start_date: "2026-12-01",
    end_date: "2026-12-07",
    budget_paise: 200000,
    target_audience: "College students and office commuters near Kothrud",
    selected_channels: ["Instagram", "WhatsApp"],
    strategy: "Pair short pouring Reels with a 10% profit-safe afternoon WhatsApp pickup offer.",
    status: "active",
    generation_source: "fallback_template",
    product_ids: [MOCK_PRODUCTS[0].id],
    activities: [],
    created_at: "2026-12-07T08:10:00Z",
    updated_at: "2026-12-07T08:10:00Z",
  },
];

const MOCK_DASHBOARD = {
  business_id: MOCK_BUSINESS.id,
  campaign_id: null,
  data_scope: "include_demo",
  active_products_count: 1,
  saved_campaigns_count: 1,
  active_campaigns_count: 1,
  summary: {
    record_count: 6,
    demo_record_count: 6,
    excluded_demo_count: 0,
    duplicate_record_count: 0,
    included_data_sources: ["demo"],
    total_recorded_reach: 2850,
    reach_aggregation: "summed_daily_reach",
    unique_reach_available: false,
    reach_aggregation_note:
      "Sum of daily recorded reach; the same person may be counted more than once.",
    total_impressions: 3900,
    impressions_record_count: 6,
    impressions_coverage_pct: 100,
    ctr_coverage: "complete",
    total_engagements: 360,
    total_clicks: 175,
    total_conversions: 28,
    total_spend_paise: 84000,
    total_attributed_revenue_paise: 319200,
    engagement_rate_pct: 12.63,
    ctr_pct: 4.49,
    conversion_rate_pct: 16.0,
    conversion_rate_denominator: "clicks",
    cost_per_conversion_paise: 3000,
    roas: 3.8,
  },
  daily_series: [
    {
      date: "2026-12-05",
      reach: 850,
      engagements: 105,
      clicks: 52,
      conversions: 8,
      spend_paise: 26000,
      attributed_revenue_paise: 91200,
      spend_inr: 260,
      attributed_revenue_inr: 912,
    },
    {
      date: "2026-12-06",
      reach: 960,
      engagements: 122,
      clicks: 59,
      conversions: 9,
      spend_paise: 28000,
      attributed_revenue_paise: 104400,
      spend_inr: 280,
      attributed_revenue_inr: 1044,
    },
    {
      date: "2026-12-07",
      reach: 1040,
      engagements: 133,
      clicks: 64,
      conversions: 11,
      spend_paise: 30000,
      attributed_revenue_paise: 123600,
      spend_inr: 300,
      attributed_revenue_inr: 1236,
    },
  ],
  platform_series: [
    {
      platform: "WhatsApp",
      reach: 750,
      engagements: 140,
      clicks: 75,
      conversions: 16,
      spend_paise: 16000,
      attributed_revenue_paise: 172800,
      spend_inr: 160,
      attributed_revenue_inr: 1728,
      cost_per_conversion_paise: 1000,
      roas: 10.8,
    },
    {
      platform: "Instagram",
      reach: 2100,
      engagements: 220,
      clicks: 100,
      conversions: 12,
      spend_paise: 68000,
      attributed_revenue_paise: 146400,
      spend_inr: 680,
      attributed_revenue_inr: 1464,
      cost_per_conversion_paise: 5667,
      roas: 2.15,
    },
  ],
  recommendations: [
    {
      priority: "high",
      supporting_metrics: { lower_cpa_platform: "WhatsApp", higher_cpa_platform: "Instagram" },
      observation:
        "WhatsApp achieved a cost per conversion of ₹10.00 (16 conversions) compared with ₹56.67 on Instagram.",
      suggested_action:
        "Test shifting 20–30% of next week's promotional budget toward WhatsApp follow-ups while keeping Instagram Reels for discovery.",
      rationale: "Lower CPA channel merits an incremental allocation test.",
      limitations: "Based on sample recorded entries.",
      generation_source: "rule_based",
    },
  ],
  records: [],
};

test.describe("MarketMate AI mocked-browser verification", () => {
  test("live backend health, protected API rejection, and auth screen", async ({
    page,
    request,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.data.supabase.configured).toBe(true);
    // Unauthenticated public health redacts internal verification config
    expect(healthJson.data.supabase.auth_verification_mode).toBe("redacted");

    expect((await request.get("/api/auth/me")).status()).toBe(401);
    expect((await request.get("/api/businesses")).status()).toBe(401);
    expect((await request.post("/api/offers/simulate", { data: {} })).status()).toBe(401);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Sign in to your workspace" })).toBeVisible();
  });

  // This test intercepts every workspace API response and injects a synthetic
  // Supabase session. It verifies rendered UI states only and must never be
  // cited as proof that live authentication, RLS, or database writes work.
  test("mocked workspace navigation, charts, offers & mobile layout", async ({ page }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.addInitScript(
      ({ key, ownerId }) => {
        window.localStorage.setItem(
          key,
          JSON.stringify({
            access_token: "e2e-token",
            refresh_token: "e2e-refresh",
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            token_type: "bearer",
            user: {
              id: ownerId,
              aud: "authenticated",
              role: "authenticated",
              email: "owner@monsoonbrew.in",
              app_metadata: { provider: "email" },
              user_metadata: {},
              created_at: "2026-12-07T08:00:00Z",
            },
          }),
        );
      },
      { key: SUPABASE_STORAGE_KEY, ownerId: MOCK_BUSINESS.owner_id },
    );

    await page.route("**/auth/v1/user**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: MOCK_BUSINESS.owner_id,
          aud: "authenticated",
          role: "authenticated",
          email: "owner@monsoonbrew.in",
        }),
      });
    });

    const okEnvelope = (data: unknown) =>
      JSON.stringify({
        ok: true,
        data,
        meta: { request_id: "e2e", timestamp: "2026-12-07T10:00:00Z" },
      });

    await page.route("**/api/businesses**", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: okEnvelope([MOCK_BUSINESS]) }),
    );
    await page.route("**/api/products**", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: okEnvelope(MOCK_PRODUCTS) }),
    );
    await page.route("**/api/campaigns**", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: okEnvelope(MOCK_CAMPAIGNS) }),
    );
    await page.route("**/api/analytics/dashboard**", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: okEnvelope(MOCK_DASHBOARD) }),
    );
    await page.route("**/api/customer-segments**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: okEnvelope([
          {
            id: "seg-1",
            business_id: MOCK_BUSINESS.id,
            name: "Afternoon college & coaching students",
            description: "Students looking for a refreshing ₹100–₹130 break.",
            customer_needs: "Fast takeaway service and upfront pricing.",
            recommended_channels: ["Instagram", "WhatsApp"],
            rationale: "Rule-based hypothesis.",
            source: "fallback_template",
            created_at: "2026-12-07T08:10:00Z",
          },
        ]),
      }),
    );
    await page.route("**/api/contents**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: okEnvelope([
          {
            id: "cnt-1",
            business_id: MOCK_BUSINESS.id,
            campaign_id: MOCK_CAMPAIGNS[0].id,
            platform: "Instagram",
            content_type: "instagram_caption",
            language: "en",
            content_body: "Beat the Pune afternoon slump with freshly blended Cold Coffee at ₹120!",
            call_to_action: "DM 'BREW' to pre-order.",
            hashtags: ["#MonsoonBrewCafe", "#PuneColdCoffee"],
            generation_source: "fallback_template",
            created_at: "2026-12-07T08:10:00Z",
          },
        ]),
      }),
    );
    await page.route("**/api/offers/simulate**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: okEnvelope({
          product_id: MOCK_PRODUCTS[0].id,
          product_name: MOCK_PRODUCTS[0].name,
          original_price_paise: 12000,
          variable_cost_paise: 4500,
          current_gross_profit_paise: 7500,
          current_gross_margin_pct: 62.5,
          discount_basis_points: 1000,
          discount_pct: 10.0,
          target_min_margin_basis_points: 2500,
          target_min_margin_pct: 25.0,
          final_price_paise: 10800,
          gross_profit_after_discount_paise: 6300,
          gross_margin_after_discount_pct: 58.33,
          max_breakeven_discount_basis_points: 6250,
          max_breakeven_discount_pct: 62.5,
          min_safe_offer_price_paise: 6000,
          max_safe_discount_basis_points: 5000,
          max_safe_discount_pct: 50.0,
          safety_status: "safe",
          is_safe_to_save: true,
          warning_message: null,
          scope_disclaimer: "Unit gross profit excludes overheads.",
          suggestions: [
            {
              offer_type: "percentage_discount",
              title: "Flat 15% introductory discount",
              discount_basis_points: 1500,
              final_price_paise: 10200,
              gross_profit_paise: 5700,
              gross_margin_pct: 55.88,
              headline: "Flat 15% OFF on Cold Coffee — now ₹102.00",
              rationale: "Safe discount preserving unit gross profit.",
            },
          ],
        }),
      }),
    );
    await page.route("**/api/offers?**", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: okEnvelope([]) }),
    );
    await page.route("**/api/offers/campaign-economics**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: okEnvelope({
          original_price_paise: 12000,
          variable_cost_paise: 4500,
          discount_basis_points: 1000,
          offer_price_paise: 10800,
          unit_contribution_paise: 6300,
          unit_contribution_margin_pct: 58.33,
          ad_spend_paise: 200000,
          expected_units_sold: 40,
          gross_revenue_paise: 432000,
          total_variable_cost_paise: 180000,
          total_contribution_paise: 252000,
          net_contribution_profit_paise: 52000,
          break_even_units: 32,
          break_even_revenue_paise: 345600,
          contribution_roas: 1.26,
          profit_status: "profitable",
          explanation: "Each sale contributes ₹63.00 toward ad spend (break-even: 32 sales).",
        }),
      }),
    );
    await page.route("**/api/tracking/summary**", (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: okEnvelope({
          business_id: MOCK_BUSINESS.id,
          campaign_id: null,
          active_links_count: 1,
          page_visits: 120,
          cta_clicks: 38,
          inquiry_intents: 21,
          confirmed_redemptions: 12,
          confirmed_units_sold: 14,
          confirmed_revenue_paise: 151200,
          confirmed_variable_cost_paise: 63000,
          confirmed_contribution_paise: 88200,
          visit_to_cta_pct: 31.67,
          cta_to_redemption_pct: 31.58,
          visit_to_redemption_pct: 10.0,
          data_scope: "genuine_only",
          excluded_demo_redemptions: 0,
          attribution_disclosure: "Visits and CTA clicks measure interest only.",
          links: [],
          recent_redemptions: [],
        }),
      }),
    );

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/overview");

    // 1. Overview Dashboard
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
    await expect(page.getByText("3.80x")).toBeVisible();
    await assertWorkspaceA11y(page, "OverviewPage");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "mocked-desktop-overview.png"),
      fullPage: true,
    });

    // 2. Campaigns
    await page.getByRole("link", { name: "Campaigns", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Campaigns", exact: true })).toBeVisible();
    await expect(page.getByText("7-Day Cold Coffee Afternoon Drive")).toBeVisible();
    await assertWorkspaceA11y(page, "CampaignsPage");

    // 3. Content Studio
    await page.getByRole("link", { name: "Content studio" }).click();
    await expect(page.getByRole("heading", { name: "Content studio", exact: true })).toBeVisible();
    await expect(page.getByText(/Beat the Pune afternoon slump/i)).toBeVisible();
    await assertWorkspaceA11y(page, "ContentStudioPage");

    // 4. Customer Insights
    await page.getByRole("link", { name: "Customer insights" }).click();
    await expect(
      page.getByRole("heading", { name: "Customer insights", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Afternoon college & coaching students")).toBeVisible();
    await assertWorkspaceA11y(page, "CustomerInsightsPage");

    // 5. Smart Offers
    await page.getByRole("link", { name: "Smart offers" }).click();
    await expect(page.getByRole("heading", { name: "Smart offers", exact: true })).toBeVisible();
    await expect(page.getByText("Margin protected")).toBeVisible();
    await assertWorkspaceA11y(page, "SmartOffersPage");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "mocked-desktop-smart-offers.png"),
      fullPage: true,
    });

    // 6. Analytics & Recommendations
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible();
    await expect(page.getByText("Campaign improvement intelligence")).toBeVisible();
    await assertWorkspaceA11y(page, "AnalyticsPage");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "mocked-desktop-analytics.png"),
      fullPage: true,
    });

    // 7. Settings
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Settings & Product Brief", exact: true }),
    ).toBeVisible();
    await assertWorkspaceA11y(page, "SettingsPage");

    // 7. Mobile responsive check (390px) — zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "mocked-mobile-analytics.png"),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
  });
});
