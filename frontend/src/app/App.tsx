import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LandingPage } from "@/pages/LandingPage";

const PublicDemoPage = lazy(() =>
  import("@/pages/PublicDemoPage").then((m) => ({ default: m.PublicDemoPage })),
);
const PublicPromoPage = lazy(() =>
  import("@/pages/PublicPromoPage").then((m) => ({ default: m.PublicPromoPage })),
);
const AuthenticatedApp = lazy(() =>
  import("@/app/AuthenticatedApp").then((m) => ({ default: m.AuthenticatedApp })),
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] items-center justify-center bg-[#F8F9FB] px-4 text-xs text-[#595959]"
    >
      Loading MarketMate AI...
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public routes load zero Supabase SDK and zero Recharts on initial paint */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/demo" element={<PublicDemoPage />} />
          <Route path="/p/:slug" element={<PublicPromoPage />} />

          {/* Auth & protected workspace routes lazy-load AuthProvider, Supabase SDK, and AppShell */}
          <Route path="/*" element={<AuthenticatedApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
