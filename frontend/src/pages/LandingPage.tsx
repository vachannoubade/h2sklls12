import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileText,
  Megaphone,
  QrCode,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/Button";

function hasStoredSupabaseSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const raw = window.localStorage.getItem(key);
        if (raw && raw.includes("access_token")) return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

const CAPABILITIES = [
  {
    icon: Store,
    title: "Business profile & INR unit economics",
    body: "Store products with integer-paise selling prices and variable costs so every campaign and discount respects real unit margins.",
  },
  {
    icon: Megaphone,
    title: "Gemini AI 7-day campaign planner",
    body: "Generate structured multi-channel Instagram & WhatsApp schedules with Pydantic schema validation and deterministic fallback.",
  },
  {
    icon: FileText,
    title: "English, Hindi & Marathi content studio",
    body: "Create Instagram captions, Reel hooks, and WhatsApp broadcasts tailored to your products and local neighbourhood.",
  },
  {
    icon: Users,
    title: "Transparent customer hypotheses",
    body: "Identify likely local buyer segments explicitly labelled as AI-inferred or template hypotheses—never fabricated market statistics.",
  },
  {
    icon: ShieldCheck,
    title: "Deterministic profit-protected offers",
    body: "Exact Python integer-paise math calculates safe discount caps, break-even campaign sales, and blocks margin-eroding offers.",
  },
  {
    icon: QrCode,
    title: "First-party tracking links & QR codes",
    body: "Launch mobile promotional pages with downloadable QR codes, deduplicated visit/CTA tracking, and separate owner-confirmed redemptions.",
  },
  {
    icon: BarChart3,
    title: "Python analytics & recommendations",
    body: "Track ROAS, CPA, CTR coverage, and conversion funnels in Recharts with evidence-based next-campaign experiments.",
  },
];

export function LandingPage() {
  const user = hasStoredSupabaseSession();

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#171717]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#166534] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-4 sm:px-6">
          <Link to="/" className="focus-visible:rounded-md">
            <BrandMark />
          </Link>

          <nav aria-label="Public navigation" className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/demo"
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#525252] hover:bg-[#F3F4F6] hover:text-[#171717]"
            >
              Live demo
            </Link>
            {user ? (
              <Link to="/overview">
                <Button size="sm">Open workspace</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="secondary" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Create workspace</Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1120px] px-4 py-12 sm:px-6 lg:py-16">
        {/* Hero */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <p className="inline-flex items-center rounded-full border border-[#C6DFCA] bg-[#EAF2EB] px-3 py-1 text-xs font-medium text-[#166534]">
              Built for Indian cafés, boutiques, salons, bakeries & local shops
            </p>
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-[#171717] sm:text-4xl">
              Practical AI marketing that protects your unit profit margins.
            </h1>
            <p className="max-w-2xl text-base leading-7 text-[#595959]">
              MarketMate AI helps Indian small businesses plan 7-day Instagram and WhatsApp
              campaigns, write English, Hindi, and Marathi copy, verify discount profitability in
              exact paise, publish first-party QR promo links, and measure real conversions.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/demo">
                <Button size="md">
                  Explore live demo
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to={user ? "/overview" : "/register"}>
                <Button variant="secondary" size="md">
                  {user ? "Go to your workspace" : "Create free workspace"}
                </Button>
              </Link>
              {!user && (
                <Link
                  to="/login"
                  className="px-2 py-1.5 text-sm font-medium text-[#166534] hover:underline"
                >
                  Sign in →
                </Link>
              )}
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-[#595959]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                Supabase PostgreSQL RLS isolation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                Deterministic Python INR & paise math
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                Zero customer PII tracking
              </span>
            </div>
          </div>

          <aside
            aria-label="Example unit economics preview"
            className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-4 lg:col-span-5"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#171717]">Sample Café Margin Guard</p>
                <p className="text-[11px] text-[#595959]">
                  Monsoon Brew Café · Cold Coffee (350ml)
                </p>
              </div>
              <span className="rounded-full border border-[#C6DFCA] bg-[#EAF2EB] px-2.5 py-0.5 text-[11px] font-medium text-[#166534]">
                Margin protected
              </span>
            </div>

            <dl className="divide-y divide-[#E5E7EB] text-xs tabular-nums">
              <div className="flex justify-between py-2">
                <dt className="text-[#595959]">Selling price / Variable cost</dt>
                <dd className="font-medium text-[#171717]">₹120.00 / ₹45.00</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#595959]">10% Offer price (BREW10)</dt>
                <dd className="font-semibold text-[#171717]">₹108.00</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#595959]">Unit gross profit & margin</dt>
                <dd className="font-semibold text-[#166534]">₹63.00 (58.33%)</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#595959]">Break-even sales on ₹2,000 spend</dt>
                <dd className="font-semibold text-[#171717]">32 confirmed sales</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#595959]">Max safe discount (25% floor)</dt>
                <dd className="font-medium text-[#171717]">50.00% (Blocked above)</dd>
              </div>
            </dl>

            <Link to="/demo" className="block">
              <Button variant="secondary" size="sm" className="w-full">
                Try live simulator in sample demo
              </Button>
            </Link>
          </aside>
        </section>

        {/* Capabilities Grid */}
        <section aria-labelledby="capabilities-heading" className="mt-16 space-y-6">
          <div className="max-w-2xl">
            <h2
              id="capabilities-heading"
              className="text-xl font-semibold tracking-[-0.02em] text-[#171717]"
            >
              Seven connected workflows built for local commerce
            </h2>
            <p className="mt-1 text-sm text-[#595959]">
              Every calculation runs deterministically in Python while Gemini powers structured
              campaigns, multilingual copy, and evidence-backed performance insights.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-2.5"
                >
                  <div className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#C6DFCA] bg-[#EAF2EB] text-[#166534]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-semibold text-[#171717]">{item.title}</h3>
                  <p className="text-xs leading-5 text-[#595959]">{item.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Transparency & Proposed Model */}
        <section
          aria-labelledby="business-model-heading"
          className="mt-16 grid gap-6 lg:grid-cols-2"
        >
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-3">
            <h2 id="business-model-heading" className="text-base font-semibold text-[#171717]">
              Honest analytics & security boundaries
            </h2>
            <ul className="space-y-2 text-xs leading-5 text-[#595959]">
              <li>
                <strong className="text-[#171717]">No click-as-sale inflation:</strong> Link visits
                and WhatsApp CTA taps are tracked separately from owner-confirmed redemptions.
              </li>
              <li>
                <strong className="text-[#171717]">Sample data isolated by default:</strong> Demo
                records are explicitly tagged and excluded from real business KPIs unless opted in.
              </li>
              <li>
                <strong className="text-[#171717]">Private workspace enforcement:</strong> Supabase
                JWT verification + PostgreSQL Row Level Security keep every merchant&apos;s data
                strictly isolated.
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-white p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#171717]">
                Proposed commercial roadmap
              </h2>
              <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-0.5 text-[11px] font-medium text-[#595959]">
                Proposal · ₹0 today
              </span>
            </div>
            <p className="text-xs leading-5 text-[#595959]">
              MarketMate AI currently operates at ₹0 cost on free-tier infrastructure. Our proposed
              future freemium model keeps a <strong className="text-[#171717]">₹0/month Starter</strong>{" "}
              tier for solo shop owners and proposes a{" "}
              <strong className="text-[#171717]">₹499/month Growth</strong> tier for multi-outlet
              businesses needing team seats and higher AI volume.
            </p>
            <div className="pt-1">
              <Link to="/register">
                <Button variant="secondary" size="sm">
                  Start free workspace
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-4 py-6 text-xs text-[#595959] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>MarketMate AI — Profit-aware marketing copilot for Indian small businesses.</p>
          <div className="flex items-center gap-4">
            <Link to="/demo" className="hover:text-[#171717] hover:underline">
              Interactive demo
            </Link>
            <Link to="/p/demo-monsoon-cold-coffee" className="hover:text-[#171717] hover:underline">
              Sample QR promo page
            </Link>
            <Link to="/login" className="hover:text-[#171717] hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
