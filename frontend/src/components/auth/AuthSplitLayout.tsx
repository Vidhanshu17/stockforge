import type { ReactNode } from "react";
import {
  Boxes,
  ShieldCheck,
  ScanBarcode,
  BellRing,
  Moon,
  Sun,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "Strict Multi-Tenant Isolation",
    desc: "Every warehouse, SKU, and movement is scoped to your organization via JWT claims and PostgreSQL RLS.",
  },
  {
    icon: ScanBarcode,
    title: "Concurrency-Safe Barcode Scans",
    desc: "Atomic row-level locking prevents negative stock and race conditions during peak warehouse dispatch.",
  },
  {
    icon: BellRing,
    title: "Celery + Redis Automation",
    desc: "Automated low-stock alerts, scheduled sweeps, and asynchronous PDF valuation reports run off-thread.",
  },
];

export function AuthSplitLayout({
  title,
  subtitle,
  children,
}: AuthSplitLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background text-foreground">
      {/* Left Brand & Architecture Panel */}
      <div className="hidden lg:flex flex-col justify-between border-r border-border bg-card p-10 relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-foreground">
              StockForge
            </p>
            <p className="text-[11px] font-mono text-muted-foreground">
              MULTI-TENANT WAREHOUSE OS
            </p>
          </div>
        </div>

        <div className="relative z-10 space-y-8 my-auto py-8 max-w-lg">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-500">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              PRODUCTION INVENTORY ENGINE
            </span>
            <h2 className="text-3xl font-semibold tracking-tight text-foreground leading-tight">
              Real-time warehouse control built for multi-site teams.
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Track SKUs across warehouses, scan inbound and outbound shipments
              without race conditions, and automate low-stock reporting.
            </p>
          </div>

          <div className="space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-xl border border-border bg-background/70 p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-500 border border-emerald-500/20">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs font-mono text-muted-foreground pt-4 border-t border-border">
          <span>FASTAPI + POSTGRESQL RLS + CELERY</span>
          <span>v1.0</span>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
              <Boxes className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold tracking-tight">
              StockForge
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg border border-border bg-card p-2 text-muted-foreground hover:text-foreground hover:border-emerald-500/40 transition-colors cursor-pointer"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="mx-auto w-full max-w-md py-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>

          {children}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Multi-tenant workspace sessions are isolated per organization.
        </p>
      </div>
    </div>
  );
}
