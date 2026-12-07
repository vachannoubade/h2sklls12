import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogIn, LogOut, Menu, X } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/Button";
import { NAV_ITEMS, type NavItem } from "@/app/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { useBusiness } from "@/features/business/BusinessContext";
import { useSystemHealth } from "@/hooks/useSystemHealth";
import { cn } from "@/lib/utils";

const SECTIONS: NavItem["section"][] = ["Workspace", "Marketing", "System"];

const LANG_LABEL: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
};

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { businesses, activeBusiness, selectBusiness } = useBusiness();
  const { health, loading: healthLoading, error: healthError } = useSystemHealth();

  const activeNav = NAV_ITEMS.find((item) => item.path === location.pathname) ?? NAV_ITEMS[0];

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const renderNav = () => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-14 items-center justify-between border-b border-[#E5E7EB] px-4">
        <Link to="/overview" className="focus-visible:rounded-md">
          <BrandMark />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#737373] hover:bg-[#F3F4F6] hover:text-[#171717] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-[#E5E7EB] px-3 py-3">
        <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#737373]">
            Workspace
          </p>
          {businesses.length > 1 && activeBusiness ? (
            <select
              aria-label="Select business workspace"
              value={activeBusiness.id}
              onChange={(e) => selectBusiness(e.target.value)}
              className="mt-1 w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-medium text-[#171717] focus:border-[#166534] focus:outline-none"
            >
              {businesses.map((biz) => (
                <option key={biz.id} value={biz.id}>
                  {biz.name}
                </option>
              ))}
            </select>
          ) : activeBusiness ? (
            <p className="mt-0.5 truncate text-[13px] font-medium text-[#171717]">
              {activeBusiness.name}
            </p>
          ) : (
            <Link
              to="/business-profile"
              className="mt-0.5 block truncate text-[13px] font-medium text-[#166534] hover:underline"
            >
              No business profile yet
            </Link>
          )}
          <p className="mt-0.5 truncate text-[11px] text-[#737373]">
            {activeBusiness
              ? `${activeBusiness.industry} · INR · ${LANG_LABEL[activeBusiness.preferred_language] ?? "English"}`
              : "INR · India · English"}
          </p>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-3">
        <div className="space-y-5">
          {SECTIONS.map((section) => {
            const items = NAV_ITEMS.filter((item) => item.section === section);
            return (
              <div key={section}>
                <p className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[#737373]">
                  {section}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.path}>
                        <NavLink
                          to={item.path}
                          end={item.path === "/overview"}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors duration-150",
                              isActive
                                ? "bg-[#EAF2EB] text-[#166534]"
                                : "text-[#525252] hover:bg-[#F3F4F6] hover:text-[#171717]",
                            )
                          }
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {!item.implemented && (
                            <span className="text-[11px] font-normal text-[#A3A3A3]">
                              Pending
                            </span>
                          )}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-[#E5E7EB] p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#171717]">{user.email}</p>
              <p className="text-[11px] text-[#737373]">Signed in</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <Link to="/login" className="block">
            <Button variant="secondary" size="sm" className="w-full justify-start">
              <LogIn className="h-3.5 w-3.5" />
              Sign in or register
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#171717]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#166534] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className="fixed inset-y-0 left-0 z-30 hidden w-[232px] border-r border-[#E5E7EB] bg-white lg:block"
      >
        {renderNav()}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#171717]/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-[264px] max-w-[85vw] border-r border-[#E5E7EB] bg-white">
            {renderNav()}
          </aside>
        </div>
      )}

      {/* Main layout */}
      <div className="flex min-h-screen flex-col lg:pl-[232px]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E7EB] text-[#525252] hover:bg-[#F8F9FB] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-[#737373] sm:inline">
                {activeBusiness ? activeBusiness.name : "MarketMate"}
              </span>
              <span className="hidden text-[#D4D4D4] sm:inline">/</span>
              <span className="truncate font-medium text-[#171717]">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/settings"
              className="hidden items-center gap-2 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 text-xs text-[#525252] hover:bg-[#F3F4F6] sm:inline-flex"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  healthLoading
                    ? "bg-[#A3A3A3]"
                    : healthError
                      ? "bg-[#B91C1C]"
                      : health?.status === "ok"
                        ? "bg-[#166534]"
                        : "bg-[#B45309]",
                )}
              />
              <span>
                {healthLoading
                  ? "Checking API"
                  : healthError
                    ? "API offline"
                    : "API connected"}
              </span>
            </Link>

            {user ? (
              <Button variant="secondary" size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            ) : (
              <Link to="/login">
                <Button variant="secondary" size="sm">
                  Sign in
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
