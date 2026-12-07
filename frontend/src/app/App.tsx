import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { NAV_ITEMS } from "@/app/navigation";
import { AuthProvider } from "@/features/auth/AuthContext";
import { LoginPage } from "@/pages/LoginPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { PendingModulePage } from "@/pages/PendingModulePage";
import { RegisterPage } from "@/pages/RegisterPage";
import { SettingsPage } from "@/pages/SettingsPage";

const pendingRoutes = NAV_ITEMS.filter((item) => !item.implemented);

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<AppShell />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            {pendingRoutes.map((item) => (
              <Route
                key={item.path}
                path={item.path}
                element={
                  <PendingModulePage
                    title={item.label}
                    plannedStage={item.plannedStage ?? "Upcoming stage"}
                    description={item.description ?? "This module is scheduled for an upcoming stage."}
                  />
                }
              />
            ))}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
