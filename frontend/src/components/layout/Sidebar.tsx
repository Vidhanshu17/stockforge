import { NavLink } from "react-router-dom";
import {
  Boxes,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./navItems";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SECTIONS: Array<"Operations" | "Catalog & Storage" | "Intelligence"> = [
  "Operations",
  "Catalog & Storage",
  "Intelligence",
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sidebarContent = (isMobile: boolean) => {
    const compact = !isMobile && collapsed;

    return (
      <div className="flex h-full flex-col bg-card border-r border-border">
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-border">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
              <Boxes className="h-5 w-5" />
            </div>
            {!compact && (
              <div className="truncate">
                <p className="text-sm font-semibold tracking-tight text-foreground">
                  StockForge
                </p>
                <p className="text-[11px] font-mono text-muted-foreground">
                  WAREHOUSE OS
                </p>
              </div>
            )}
          </div>

          {isMobile ? (
            <button
              onClick={onCloseMobile}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              onClick={onToggleCollapse}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
              title={compact ? "Expand sidebar" : "Collapse sidebar"}
            >
              {compact ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {SECTIONS.map((section) => {
            const items = NAV_ITEMS.filter((item) => item.section === section);
            return (
              <div key={section} className="space-y-1">
                {!compact && (
                  <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {section}
                  </p>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={isMobile ? onCloseMobile : undefined}
                      title={compact ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          "group flex items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-all",
                          isActive
                            ? "bg-emerald-500/12 text-emerald-500 border border-emerald-500/20"
                            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground border border-transparent",
                          compact && "justify-center px-2"
                        )
                      }
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" />
                        {!compact && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </div>
                      {!compact && item.badge && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* System Status Footer */}
        <div className="p-3 border-t border-border">
          <div
            className={cn(
              "rounded-lg bg-muted/60 p-2.5 border border-border/80",
              compact && "flex justify-center p-2"
            )}
          >
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              {!compact && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-foreground truncate">
                      Tenant Isolation
                    </p>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground truncate">
                    RLS + Celery Ready
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 transition-[width] duration-200",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
