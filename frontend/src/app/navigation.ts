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
  plannedStage?: string;
  description?: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    path: "/",
    icon: LayoutDashboard,
    section: "Workspace",
    implemented: true,
  },
  {
    label: "Business profile",
    path: "/business-profile",
    icon: Building2,
    section: "Workspace",
    implemented: false,
    plannedStage: "Stage 01",
    description:
      "Configure your business identity, location, target geography, monthly marketing budget in INR, and product catalog with unit costs.",
  },
  {
    label: "Campaigns",
    path: "/campaigns",
    icon: Megaphone,
    section: "Marketing",
    implemented: false,
    plannedStage: "Stage 02",
    description:
      "Plan product-focused marketing campaigns with structured schedules, target channels, budgets, and execution checklists.",
  },
  {
    label: "Content studio",
    path: "/content-studio",
    icon: FileText,
    section: "Marketing",
    implemented: false,
    plannedStage: "Stage 02",
    description:
      "Generate ready-to-post Instagram, Facebook, and WhatsApp captions, calls to action, and hashtags in English, Hindi, and Marathi.",
  },
  {
    label: "Customer insights",
    path: "/customer-insights",
    icon: Users,
    section: "Marketing",
    implemented: false,
    plannedStage: "Stage 02",
    description:
      "Identify potential local customer segments, their needs, and recommended outreach channels with clear source attribution.",
  },
  {
    label: "Smart offers",
    path: "/smart-offers",
    icon: Percent,
    section: "Marketing",
    implemented: false,
    plannedStage: "Stage 03",
    description:
      "Design promotional discounts with deterministic profit-margin protection in integer paise so discounts never erode unit profitability.",
  },
  {
    label: "Analytics",
    path: "/analytics",
    icon: BarChart3,
    section: "System",
    implemented: false,
    plannedStage: "Stage 04",
    description:
      "Record campaign results, inspect interactive performance charts, and receive evidence-backed optimization recommendations.",
  },
  {
    label: "Settings",
    path: "/settings",
    icon: Settings,
    section: "System",
    implemented: true,
  },
];
