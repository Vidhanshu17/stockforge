import {
  LayoutDashboard,
  ScanBarcode,
  Package,
  Warehouse,
  ArrowLeftRight,
  FileSpreadsheet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: "Operations" | "Catalog & Storage" | "Intelligence";
  shortcut?: string;
  badge?: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
    section: "Operations",
    shortcut: "G D",
  },
  {
    label: "Live Scan Station",
    path: "/scanner",
    icon: ScanBarcode,
    section: "Operations",
    shortcut: "G S",
    badge: "LIVE",
  },
  {
    label: "Inventory Catalog",
    path: "/inventory",
    icon: Package,
    section: "Catalog & Storage",
    shortcut: "G I",
  },
  {
    label: "Warehouses",
    path: "/warehouses",
    icon: Warehouse,
    section: "Catalog & Storage",
    shortcut: "G W",
  },
  {
    label: "Audit Ledger",
    path: "/movements",
    icon: ArrowLeftRight,
    section: "Intelligence",
    shortcut: "G M",
  },
  {
    label: "PDF Reports & Alerts",
    path: "/reports",
    icon: FileSpreadsheet,
    section: "Intelligence",
    shortcut: "G R",
  },
];
