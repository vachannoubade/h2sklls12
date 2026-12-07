import {
  BarChart3,
  Building2,
  FileText,
  LayoutDashboard,
  Megaphone,
  Percent,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: "Workspace" | "Marketing" | "System";
  implemented: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    path: "/overview",
    icon: LayoutDashboard,
    section: "Workspace",
    implemented: true,
  },
  {
    label: "Business profile",
    path: "/business-profile",
    icon: Building2,
    section: "Workspace",
    implemented: true,
  },
  {
    label: "Campaigns",
    path: "/campaigns",
    icon: Megaphone,
    section: "Marketing",
    implemented: true,
  },
  {
    label: "Content studio",
    path: "/content-studio",
    icon: FileText,
    section: "Marketing",
    implemented: true,
  },
  {
    label: "Customer insights",
    path: "/customer-insights",
    icon: Users,
    section: "Marketing",
    implemented: true,
  },
  {
    label: "Smart offers",
    path: "/smart-offers",
    icon: Percent,
    section: "Marketing",
    implemented: true,
  },
  {
    label: "Analytics",
    path: "/analytics",
    icon: BarChart3,
    section: "System",
    implemented: true,
  },
  {
    label: "Settings",
    path: "/settings",
    icon: Settings,
    section: "System",
    implemented: true,
  },
];
