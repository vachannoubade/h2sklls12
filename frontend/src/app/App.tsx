import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { AuthProvider, useAuth } from "@/features/auth/AuthContext";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { BusinessProvider } from "@/features/business/BusinessContext";

const LandingPage = lazy(() =>
  import("@/pages/LandingPage").then((m) => ({ default: m.LandingPage })),
);
const PublicDemoPage = lazy(() =>
  import("@/pages/PublicDemoPage").then((m) => ({ default: m.PublicDemoPage })),
);
const PublicPromoPage = lazy(() =>
  import("@/pages/PublicPromoPage").then((m) => ({ default: m.PublicPromoPage })),
);
const LoginPage = lazy(() =>
  import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })),
);
const OverviewPage = lazy(() =>
  import("@/pages/OverviewPage").then((m) => ({ default: m.OverviewPage })),
);
const BusinessProfilePage = lazy(() =>
  import("@/pages/BusinessProfilePage").then((m) => ({ default: m.BusinessProfilePage })),
);
const CampaignsPage = lazy(() =>
  import("@/pages/CampaignsPage").then((m) => ({ default: m.CampaignsPage })),
);
const ContentStudioPage = lazy(() =>
  import("@/pages/ContentStudioPage").then((m) => ({ default: m.ContentStudioPage })),
);
const CustomerInsightsPage = lazy(() =>
  import("@/pages/CustomerInsightsPage").then((m) => ({ default: m.CustomerInsightsPage })),
);
const SmartOffersPage = lazy(() =>
  import("@/pages/SmartOffersPage").then((m) => ({ default: m.SmartOffersPage })),
);
const AnalyticsPage = lazy(() =>
  import("@/pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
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

function HomeRoute() {
  const { user, loading } = useAuth();
  if (!loading && user) {
    return <Navigate to="/overview" replace />;
  }
  return <LandingPage />;
}

export function App() {
  return (
    <AuthProvider>
      <BusinessProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<HomeRoute />} />
              <Route path="/welcome" element={<LandingPage />} />
              <Route path="/demo" element={<PublicDemoPage />} />
              <Route path="/p/:slug" element={<PublicPromoPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Protected authenticated workspace routes */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route path="/overview" element={<OverviewPage />} />
                <Route path="/business-profile" element={<BusinessProfilePage />} />
                <Route path="/campaigns" element={<CampaignsPage />} />
                <Route path="/content-studio" element={<ContentStudioPage />} />
                <Route path="/customer-insights" element={<CustomerInsightsPage />} />
                <Route path="/smart-offers" element={<SmartOffersPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </BusinessProvider>
    </AuthProvider>
  );
}

export default App;
