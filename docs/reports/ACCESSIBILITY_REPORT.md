# MarketMate AI — Accessibility Audit Report (WCAG 2.1 AA)

**Date**: 2026-12-07
**Branch**: `competition-hardening`
**Tools Executed**: `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`), Google Lighthouse Accessibility Audit, and 390px mobile responsive overflow checks.

---

## 1. Automated Audit Summary

| Audit | Scope | Result |
|---|---|---|
| **Lighthouse Accessibility** (`/`) | Public Landing Page | **100 / 100** |
| **Lighthouse Accessibility** (`/demo`) | Interactive Sample Demo (charts, sliders, QR, tables) | **100 / 100** |
| **Lighthouse Accessibility** (`/p/demo-monsoon-cold-coffee`) | First-Party Public QR Promo Page | **100 / 100** |
| **`@axe-core/playwright`** (Live Public Suite) | Landing (desktop & mobile), Demo (desktop), Promo QR, Login, Register | **0 Critical, 0 Serious violations** |
| **`@axe-core/playwright`** (Workspace Suite) | Overview, Campaigns, Content Studio, Customer Insights, Smart Offers, Analytics, Settings | **0 Critical, 0 Serious violations** |
| **Responsive Mobile Layout** (390×844) | Landing, Interactive Demo, Analytics | **0 horizontal overflow** (`scrollWidth <= clientWidth`) |

---

## 2. Accessibility Issues Found & Remediated

1. **Critical `button-name` Violation (`CampaignsPage.tsx`)**: `@axe-core/playwright` identified an icon-only schedule expand/collapse `<Button>` lacking discernible text (WCAG 4.1.2). Remediated by adding dynamic `aria-label` (`Show schedule for <name>` / `Hide schedule for <name>`), `aria-expanded`, and `aria-hidden="true"` on decorative icons.
2. **Missing Landmark (`LoginPage.tsx`, `RegisterPage.tsx`)**: Wrapped auth cards in semantic `<main>` landmarks.
3. **Skip Navigation & Focus Management (`AppShell.tsx`, `LandingPage.tsx`, `PublicDemoPage.tsx`, `PublicPromoPage.tsx`)**: Added keyboard-accessible `Skip to main content` links targeting `#main-content`, explicit `aria-label` on the mobile navigation dialog (`role="dialog" aria-modal="true"`), Escape-to-close drawer behavior, and visible `:focus-visible` 2px `#166534` focus outlines.
4. **Color Contrast Hardening**: Upgraded muted text token `--color-muted` from `#737373` (borderline on `#F8F9FB`) to `#595959` (**7.0:1** on `#FFFFFF` and **6.65:1** on `#F8F9FB`), exceeding WCAG 2.1 AA 4.5:1 requirements.
5. **Accessible Chart Summaries & Data Tables (`AccessibleChartTable.tsx`)**: Added textual chart summaries and keyboard-toggleable HTML `<table>` views with `<caption className="sr-only">` and `scope="col"` headers beneath Recharts visualizations on Overview, Analytics, and Interactive Demo pages.
6. **Reduced Motion & Live Regions**: Preserved `@media (prefers-reduced-motion: reduce)` CSS rules, disabled Recharts SVG animation (`isAnimationActive={false}`), and used `role="status"` / `aria-live="polite"` and `role="alert"` for form feedback and errors.

---

## 3. Residual Accessibility Limitations

- Full manual screen-reader walkthroughs (NVDA/VoiceOver) were not executed in this automated environment; automated axe-core + Lighthouse checks verify programmatic WCAG 2.1 AA conformance but do not replace human assistive-technology usability testing.
