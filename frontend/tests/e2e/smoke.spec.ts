import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/reports/screenshots");
const SUPABASE_STORAGE_KEY = "sb-kqfcinsdtruxbtnyepwf-auth-token";

const MOCK_BUSINESS = {
  id: "11111111-1111-1111-1111-111111111111",
  owner_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  name: "Kothrud Chai & Bakehouse",
  industry: "Café & Bakery",
  description: "Freshly brewed masala chai, filter coffee, and warm bun maska.",
  location: "Kothrud, Pune",
  target_geography: "Within 5 km of Kothrud & Karve Nagar",
  business_goal: "Grow weekday afternoon walk-ins and WhatsApp flask orders",
  marketing_budget_paise: 600000,
  preferred_language: "en",
  created_at: "2026-12-07T08:00:00Z",
  updated_at: "2026-12-07T08:00:00Z",
};

const MOCK_PRODUCTS = [
  {
    id: "22222222-2222-2222-2222-222222222222",
    business_id: MOCK_BUSINESS.id,
    name: "Signature Masala Chai Flask (1L)",
    description: "Serves 5–6 cups with ginger & cardamom",
    category: "Beverages",
    selling_price_paise: 26000,
    variable_cost_paise: 9500,
    is_active: true,
    unit_gross_profit_paise: 16500,
    unit_gross_margin_pct: 63.46,
    created_at: "2026-12-07T08:05:00Z",
    updated_at: "2026-12-07T08:05:00Z",
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    business_id: MOCK_BUSINESS.id,
    name: "Filter Coffee & Bun Maska Combo",
    description: "Morning commuter favorite",
    category: "Combos",
    selling_price_paise: 14000,
    variable_cost_paise: 5500,
    is_active: true,
    unit_gross_profit_paise: 8500,
    unit_gross_margin_pct: 60.71,
    created_at: "2026-12-07T08:06:00Z",
    updated_at: "2026-12-07T08:06:00Z",
  },
];

test.describe("Stage 01 Supabase connectivity, auth protection & workspace UI", () => {
  test("live backend health, protected API rejection, and auth screens", async ({
    page,
    request,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Verify live backend health & Supabase connectivity
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.data.stage).toBe("stage_01");
    expect(healthJson.data.supabase.configured).toBe(true);
    expect(healthJson.data.supabase.auth_verification_mode).toBe("jwks_asymmetric");
    expect(healthJson.data.supabase.live_connectivity).toBe("connected");

    // Verify protected endpoints reject unauthenticated requests
    expect((await request.get("/api/auth/me")).status()).toBe(401);
    expect((await request.get("/api/businesses")).status()).toBe(401);

    // Unauthenticated navigation to / redirects to /login
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign in to your workspace" })).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "stage01-desktop-login.png"),
      fullPage: true,
    });

    await page.getByRole("link", { name: "Create account" }).click();
    await expect(
      page.getByRole("heading", { name: "Create your MarketMate account" }),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("desktop & mobile business profile and product catalog UI verification", async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.addInitScript(
      ({ key, ownerId }) => {
        const fakeSession = {
          access_token: "e2e-ui-preview-token",
          refresh_token: "e2e-ui-refresh-token",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: "bearer",
          user: {
            id: ownerId,
            aud: "authenticated",
            role: "authenticated",
            email: "owner@kothrudchai.in",
            app_metadata: { provider: "email" },
            user_metadata: {},
            created_at: "2026-12-07T08:00:00Z",
          },
        };
        window.localStorage.setItem(key, JSON.stringify(fakeSession));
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
          email: "owner@kothrudchai.in",
        }),
      });
    });

    await page.route("**/api/businesses**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: [MOCK_BUSINESS],
          meta: { request_id: "e2e-biz", timestamp: "2026-12-07T08:00:00Z" },
        }),
      });
    });

    await page.route("**/api/products**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: MOCK_PRODUCTS,
          meta: { request_id: "e2e-prod", timestamp: "2026-12-07T08:00:00Z" },
        }),
      });
    });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/business-profile");

    await expect(
      page.getByRole("heading", { name: "Business profile", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel(/Business name/i)).toHaveValue("Kothrud Chai & Bakehouse");
    await expect(page.getByText("Signature Masala Chai Flask (1L)").first()).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "stage01-desktop-business-profile.png"),
      fullPage: true,
    });

    // Mobile responsive check (390px) — zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "stage01-mobile-business-profile.png"),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
  });
});
