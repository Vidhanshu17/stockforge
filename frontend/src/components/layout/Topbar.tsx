import { useNavigate } from "react-router-dom";
import {
  Building2,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  Bell,
} from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

interface TopbarProps {
  onOpenMobileMenu: () => void;
  onOpenCommand: () => void;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function Topbar({ onOpenMobileMenu, onOpenCommand }: TopbarProps) {
  const { theme, toggleTheme } = useTheme();
  const { session, logout } = useAuth();
  const navigate = useNavigate();

  const tenantName = session?.tenant.name ?? "Unknown Tenant";
  const planTier = (session?.tenant.plan_tier ?? "pro").toUpperCase();
  const userName = session?.user.full_name ?? "Operator";
  const userRole = (session?.user.role ?? "staff").toUpperCase();

  const handleLogout = () => {
    logout();
    toast.success("Signed out of tenant workspace");
    navigate("/login", { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/85 px-4 lg:px-6 backdrop-blur-md">
      {/* Left: Mobile Menu + Active Tenant Pill */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-1.5 min-w-0">
          <Building2 className="h-4 w-4 text-emerald-500 shrink-0" />
          <span className="text-sm font-medium text-foreground truncate max-w-[150px] sm:max-w-xs">
            {tenantName}
          </span>
          <span className="hidden sm:inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-500 shrink-0">
            {planTier}
          </span>
        </div>

        {api.isMock && (
          <span
            title="Running against contract-locked localStorage mock engine"
            className="hidden xl:inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-500"
          >
            MOCK API
          </span>
        )}
      </div>

      {/* Right: Command Palette, Alerts, Theme Toggle, Profile & Logout */}
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenCommand}
          className="hidden sm:flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-muted-foreground hover:border-emerald-500/40 hover:text-foreground transition-colors cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Quick jump...</span>
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Ctrl K
          </kbd>
        </button>

        <button
          onClick={onOpenCommand}
          className="sm:hidden rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          aria-label="Open command menu"
        >
          <Search className="h-4 w-4" />
        </button>

        <button
          onClick={() => navigate("/reports")}
          className="relative rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          aria-label="Low stock alerts"
          title="Low-stock alerts & reports"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500" />
        </button>

        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          aria-label="Toggle theme"
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        <div className="ml-1 flex items-center gap-2.5 pl-2.5 border-l border-border">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/30 font-mono text-xs font-semibold text-emerald-500 shrink-0">
            {getInitials(userName)}
          </div>
          <div className="hidden md:block leading-tight">
            <p className="text-xs font-medium text-foreground max-w-[120px] truncate">
              {userName}
            </p>
            <p className="text-[11px] font-mono text-muted-foreground">
              {userRole}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg p-2 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500 transition-colors cursor-pointer"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
