import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { NAV_ITEMS } from "@/app/navigation";
import { AuthProvider } from "@/features/auth/AuthContext";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { BusinessProvider } from "@/features/business/BusinessContext";
import { BusinessProfilePage } from "@/pages/BusinessProfilePage";
import { LoginPage } from "@/pages/LoginPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { PendingModulePage } from "@/pages/PendingModulePage";
import { RegisterPage } from "@/pages/RegisterPage";
import { SettingsPage } from "@/pages/SettingsPage";

const pendingRoutes = NAV_ITEMS.filter((item) => !item.implemented);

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
              <Route path="/settings" element={<SettingsPage />} />
              {pendingRoutes.map((item) => (
                <Route
                  key={item.path}
                  path={item.path}
                  element={
                    <PendingModulePage
                      title={item.label}
                      plannedStage={item.plannedStage ?? "Upcoming stage"}
                      description={
                        item.description ?? "This module is scheduled for an upcoming stage."
                      }
                    />
                  }
                />
              ))}
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </BusinessProvider>
    </AuthProvider>
  );
}

export default App;
