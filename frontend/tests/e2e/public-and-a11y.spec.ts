import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PUBLIC_SCREENSHOT_DIR = path.resolve(
  process.cwd(),
  "..",
  "docs",
  "reports",
  "screenshots",
);

async function assertNoSeriousA11yViolations(page: Page, pageLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(
    seriousOrCritical,
    `${pageLabel} had serious/critical axe-core WCAG 2.1 AA violations: ${JSON.stringify(
      seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.length,
      })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

test.describe("Live public experience & WCAG 2.1 AA accessibility verification", () => {
  // ZERO API route interception: hits the real local FastAPI backend and built frontend.
  test("public landing, interactive demo, promo QR page, and auth routes pass live checks + axe-core WCAG 2.1 AA", async ({
    page,
  }) => {
    fs.mkdirSync(PUBLIC_SCREENSHOT_DIR, { recursive: true });
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 860 });

    // 1. Public Landing Page (/)
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: /Practical AI marketing that protects your unit profit margins/i,
      }),
    ).toBeVisible();
    await assertNoSeriousA11yViolations(page, "LandingPage (desktop)");
    await page.screenshot({
      path: path.join(PUBLIC_SCREENSHOT_DIR, "live-landing-desktop.png"),
      fullPage: true,
    });

    // 2. Isolated Interactive Demo (/demo) — live Python calculations + QR + Recharts + Data Table
    await page.getByRole("link", { name: /Explore live demo/i }).click();
    await expect(
      page.getByRole("heading", { name: /Interactive MarketMate AI Demo/i }),
    ).toBeVisible();
    await expect(page.getByText(/Isolated Public Sample Demo/i)).toBeVisible();
    await expect(page.getByText(/32 unit\(s\)/i)).toBeVisible();

    // Verify accessible chart data table toggles cleanly by keyboard/click
    await page.getByRole("button", { name: /View data table/i }).click();
    await expect(page.getByRole("table")).toBeVisible();

    await assertNoSeriousA11yViolations(page, "PublicDemoPage (desktop)");
    await page.screenshot({
      path: path.join(PUBLIC_SCREENSHOT_DIR, "live-demo-desktop.png"),
      fullPage: true,
    });

    // 3. First-Party Public Promotional Landing Page (/p/demo-monsoon-cold-coffee)
    await page.goto("/p/demo-monsoon-cold-coffee");
    await expect(
      page.getByRole("heading", { name: /10% Off Chilled House-Blend Cold Coffee/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: /I'm interested/i }).click();
    await expect(page.getByText(/Sample demo interaction recorded/i)).toBeVisible();
    await assertNoSeriousA11yViolations(page, "PublicPromoPage (desktop)");
    await page.screenshot({
      path: path.join(PUBLIC_SCREENSHOT_DIR, "live-promo-qr-desktop.png"),
      fullPage: true,
    });

    // 4. Login & Register pages WCAG 2.1 AA
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in to your workspace" })).toBeVisible();
    await assertNoSeriousA11yViolations(page, "LoginPage (desktop)");

    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: /Create your MarketMate account/i }),
    ).toBeVisible();
    await assertNoSeriousA11yViolations(page, "RegisterPage (desktop)");

    // 5. Keyboard-only navigation & focus check on Landing Page
    await page.goto("/");
    await page.keyboard.press("Tab");
    const focusedText = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    expect(focusedText).toContain("Skip to main content");
    await page.keyboard.press("Enter");

    // 6. Tablet responsive audit (768x1024) — zero horizontal overflow + axe-core AA
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    const tabletLandingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(tabletLandingOverflow).toBe(false);
    await assertNoSeriousA11yViolations(page, "LandingPage (tablet)");

    await page.goto("/demo");
    await expect(
      page.getByRole("heading", { name: /Interactive MarketMate AI Demo/i }),
    ).toBeVisible();
    const tabletDemoOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(tabletDemoOverflow).toBe(false);
    await assertNoSeriousA11yViolations(page, "PublicDemoPage (tablet)");

    // 7. Mobile responsive audit (390px) — zero horizontal overflow + axe-core AA
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const landingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(landingOverflow).toBe(false);
    await assertNoSeriousA11yViolations(page, "LandingPage (mobile)");

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: /Interactive MarketMate AI Demo/i })).toBeVisible();
    const demoOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(demoOverflow).toBe(false);
    await page.screenshot({
      path: path.join(PUBLIC_SCREENSHOT_DIR, "live-demo-mobile.png"),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
  });
});
