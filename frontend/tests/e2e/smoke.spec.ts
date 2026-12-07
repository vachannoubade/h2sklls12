import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/reports/screenshots");

test.describe("Stage 00 production smoke & responsive verification", () => {
  test("desktop overview, health integration, navigation, and auth rejection", async ({
    page,
    request,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Verify backend health & protected endpoint rejection directly
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.data.service).toBe("MarketMate AI");

    const unauthRes = await request.get("/api/auth/me");
    expect(unauthRes.status()).toBe(401);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.getByText("Welcome to MarketMate AI")).toBeVisible();
    await expect(page.getByText("Online")).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "stage00-desktop-overview.png"),
      fullPage: true,
    });

    // Navigate to a pending module and verify honest state
    await page.getByRole("link", { name: /Business profile/i }).first().click();
    await expect(page.getByRole("heading", { name: "Business profile" })).toBeVisible();
    await expect(page.getByText("Scheduled for Stage 01")).toBeVisible();

    // Navigate to Settings and verify live diagnostics
    await page.getByRole("link", { name: /Settings/i }).first().click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(page.getByText("Service diagnostics")).toBeVisible();

    // Navigate to Login and verify graceful unconfigured banner
    await page.getByRole("link", { name: /Sign in/i }).first().click();
    await expect(page.getByRole("heading", { name: "Sign in to your workspace" })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("mobile layout has zero horizontal overflow and working drawer", async ({ page }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.getByText("Online")).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "stage00-mobile-overview.png"),
      fullPage: true,
    });

    // Open mobile navigation drawer
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByRole("link", { name: /Settings/i }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
