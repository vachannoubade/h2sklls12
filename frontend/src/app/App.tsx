import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { AuthProvider } from "@/features/auth/AuthContext";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { BusinessProvider } from "@/features/business/BusinessContext";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { BusinessProfilePage } from "@/pages/BusinessProfilePage";
import { CampaignsPage } from "@/pages/CampaignsPage";
import { ContentStudioPage } from "@/pages/ContentStudioPage";
import { CustomerInsightsPage } from "@/pages/CustomerInsightsPage";
import { LoginPage } from "@/pages/LoginPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { SmartOffersPage } from "@/pages/SmartOffersPage";

export function App() {
  return (
    <AuthProvider>
      <BusinessProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<OverviewPage />} />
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
        </BrowserRouter>
      </BusinessProvider>
    </AuthProvider>
  );
}

export default App;
