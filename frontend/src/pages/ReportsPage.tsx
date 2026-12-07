import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import type { ReportJob, ReportStatus, ReportType } from "@/types/api";

const REPORT_TEMPLATES: Array<{
  type: ReportType;
  title: string;
  desc: string;
  tag: string;
}> = [
  {
    type: "stock_valuation",
    title: "Inventory Stock Valuation",
    desc: "Full SKU breakdown with unit costs, on-hand quantities, and total capital valuation.",
    tag: "FINANCE",
  },
  {
    type: "low_stock_reorder",
    title: "Low-Stock Reorder Sheet",
    desc: "All SKUs at or below reorder threshold with recommended supplier purchase quantities.",
    tag: "PROCUREMENT",
  },
  {
    type: "monthly_movements",
    title: "Movement Audit Summary",
    desc: "Chronological snapshot of inbound, outbound, transfer, and adjustment ledger events.",
    tag: "COMPLIANCE",
  },
];

const STATUS_META: Record<
  ReportStatus,
  { label: string; badgeClass: string; spin?: boolean }
> = {
  pending: {
    label: "QUEUED",
    badgeClass: "border-amber-500/30 bg-amber-500/12 text-amber-500",
    spin: true,
  },
  processing: {
    label: "RENDERING PDF",
    badgeClass: "border-sky-500/30 bg-sky-500/12 text-sky-400",
    spin: true,
  },
  completed: {
    label: "COMPLETED",
    badgeClass: "border-emerald-500/30 bg-emerald-500/12 text-emerald-500",
  },
  failed: {
    label: "FAILED",
    badgeClass: "border-rose-500/30 bg-rose-500/12 text-rose-500",
  },
};

const alertSettingsSchema = z.object({
  alert_email: z.string().trim().email("Enter a valid alert recipient email"),
  daily_digest_enabled: z.boolean(),
});

function formatReportLabel(type: ReportType): string {
  return (
    REPORT_TEMPLATES.find((t) => t.type === type)?.title ?? type
  );
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function ReportsPage() {
  const queryClient = useQueryClient();
  const { session, updateTenantState } = useAuth();

  const [selectedType, setSelectedType] =
    useState<ReportType>("stock_valuation");
  const [warehouseId, setWarehouseId] = useState<string>("ALL");

  const [alertEmail, setAlertEmail] = useState(
    session?.tenant.alert_email ?? ""
  );
  const [dailyDigest, setDailyDigest] = useState(
    session?.tenant.daily_digest_enabled ?? true
  );
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    if (session?.tenant) {
      setAlertEmail(session.tenant.alert_email);
      setDailyDigest(session.tenant.daily_digest_enabled);
    }
  }, [session?.tenant]);

  const { data: warehouses = [] } = useQuery({
    queryKey: ["warehouses"],
    queryFn: api.warehouses.list,
  });

  const {
    data: reports = [],
    isLoading: reportsLoading,
    isFetching: reportsFetching,
    refetch: refetchReports,
  } = useQuery({
    queryKey: ["reports"],
    queryFn: api.reports.list,
    // Poll every 1s while any Celery job is pending or rendering
    refetchInterval: (query) => {
      const jobs = query.state.data ?? [];
      return jobs.some(
        (j) => j.status === "pending" || j.status === "processing"
      )
        ? 1000
        : false;
    },
  });

  const hasActiveJobs = reports.some(
    (r) => r.status === "pending" || r.status === "processing"
  );

  const generateMutation = useMutation({
    mutationFn: () =>
      api.reports.generate({
        report_type: selectedType,
        warehouse_id: warehouseId === "ALL" ? null : warehouseId,
      }),
    onSuccess: (job: ReportJob) => {
      toast.success(
        `Queued ${formatReportLabel(job.report_type)} on background worker`
      );
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to queue PDF report"
      );
    },
  });

  const saveSettingsMutation = useMutation({
    mutationFn: api.reports.updateAlertSettings,
    onSuccess: (updatedTenant) => {
      updateTenantState(updatedTenant);
      toast.success("Low-stock alert settings saved");
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to update settings"
      );
    },
  });

  const sweepMutation = useMutation({
    mutationFn: api.reports.triggerStockSweep,
    onSuccess: (res) => {
      if (res.low_stock_found === 0) {
        toast.success("Sweep complete: all warehouse SKUs are healthy");
      } else {
        toast.warning(
          `Sweep flagged ${res.low_stock_found} low-stock SKU level(s) -> alert queued for ${res.alert_email}`
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Stock sweep failed");
    },
  });

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    const parsed = alertSettingsSchema.safeParse({
      alert_email: alertEmail,
      daily_digest_enabled: dailyDigest,
    });
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? "Invalid email");
      return;
    }
    saveSettingsMutation.mutate(parsed.data);
  };

  const handleResetDemo = () => {
    api.resetDemo();
    void queryClient.invalidateQueries();
    toast.success("Demo mock database reset to initial seeded state");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            PDF Reports &amp; Alert Automation
          </h1>
          <p className="text-sm text-muted-foreground">
            Queue asynchronous WeasyPrint PDF reports and configure Celery
            low-stock email alerts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {api.isMock && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground hover:border-amber-500/40 hover:text-amber-500 transition-colors cursor-pointer"
              title="Restore initial seeded demo inventory and movements"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          )}

          <button
            type="button"
            onClick={() => void refetchReports()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                (reportsFetching || hasActiveJobs) && "animate-spin"
              )}
            />
            {hasActiveJobs ? "Polling Worker..." : "Refresh Jobs"}
          </button>
        </div>
      </div>

      {/* Top Grid: PDF Generator + Alert Automation */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Async PDF Report Generator */}
        <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 text-emerald-500">
                <FileSpreadsheet className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Generate Async PDF Report
                </h2>
                <p className="text-xs text-muted-foreground">
                  Offloads rendering to background worker with live status
                  polling
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-3">
            {REPORT_TEMPLATES.map((tpl) => {
              const active = selectedType === tpl.type;
              return (
                <button
                  key={tpl.type}
                  type="button"
                  onClick={() => setSelectedType(tpl.type)}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer",
                    active
                      ? "border-emerald-500 bg-emerald-500/10"
                      : "border-border bg-background/70 hover:border-emerald-500/40"
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText
                        className={cn(
                          "h-4 w-4",
                          active ? "text-emerald-500" : "text-muted-foreground"
                        )}
                      />
                      <p className="text-sm font-semibold text-foreground">
                        {tpl.title}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {tpl.desc}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0",
                      active
                        ? "bg-emerald-500/20 text-emerald-500"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {tpl.tag}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3 pt-2 border-t border-border">
            <div className="flex-1 space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Warehouse Scope
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              >
                <option value="ALL">All Tenant Warehouses</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
            >
              {generateMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              Queue PDF Generation
            </button>
          </div>
        </div>

        {/* Right: Alert Settings & On-Demand Celery Sweep */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleSaveSettings}
            className="rounded-xl border border-border bg-card p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/12 text-amber-500">
                <BellRing className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Low-Stock Alert Routing
                </h2>
                <p className="text-xs text-muted-foreground">
                  Configure email dispatch when SKUs cross thresholds
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Alert Recipient Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="email"
                  value={alertEmail}
                  onChange={(e) => setAlertEmail(e.target.value)}
                  placeholder="alerts@company.io"
                  className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none"
                />
              </div>
              {emailError && (
                <p className="text-xs text-rose-500">{emailError}</p>
              )}
            </div>

            <label className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/70 p-3.5 cursor-pointer select-none">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Daily Celery Beat Digest
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Automatically run a scheduled low-stock audit every 24 hours.
                </p>
              </div>
              <input
                type="checkbox"
                checked={dailyDigest}
                onChange={(e) => setDailyDigest(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-500 rounded cursor-pointer"
              />
            </label>

            <button
              type="submit"
              disabled={saveSettingsMutation.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {saveSettingsMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Alert Configuration
            </button>
          </form>

          {/* Manual Celery Sweep Trigger */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                On-Demand Low-Stock Sweep
              </h3>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                CELERY TASK
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Immediately scan every warehouse level in this tenant, flag
              unnotified breaches, and dispatch an alert digest to{" "}
              <span className="font-mono text-foreground">{alertEmail}</span>.
            </p>
            <button
              type="button"
              onClick={() => sweepMutation.mutate()}
              disabled={sweepMutation.isPending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-4 py-2.5 text-xs font-semibold text-amber-500 hover:bg-amber-500 hover:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {sweepMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {sweepMutation.isPending
                ? "Running Tenant Sweep..."
                : "Run Low-Stock Sweep Now"}
            </button>
          </div>
        </div>
      </div>

      {/* Async Report Job Queue History */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Report Job Queue
            </h2>
            <p className="text-xs text-muted-foreground">
              Live background job status and downloadable PDF artifacts
            </p>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {reports.length} job{reports.length === 1 ? "" : "s"}
          </span>
        </div>

        {reportsLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            Loading report jobs...
          </div>
        ) : reports.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Clock className="mx-auto h-8 w-8 text-muted-foreground opacity-60" />
            <p className="text-sm font-medium text-foreground">
              No PDF reports generated yet
            </p>
            <p className="text-xs text-muted-foreground">
              Select a report template above and click Queue PDF Generation.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {reports.map((job) => {
              const status = STATUS_META[job.status];
              return (
                <div
                  key={job.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-muted/25 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {formatReportLabel(job.report_type)}
                      </p>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold",
                          status.badgeClass
                        )}
                      >
                        {status.spin ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : job.status === "completed" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {status.label}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Scope: {job.warehouse_name ?? "All Warehouses"} | Queued:{" "}
                      {formatDateTime(job.created_at)} | ID: {job.id}
                    </p>
                    {job.error_message && (
                      <p className="text-xs text-rose-500">
                        {job.error_message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {job.status === "completed" && job.file_url ? (
                      <>
                        <a
                          href={job.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-emerald-500/40 hover:text-emerald-500 transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open PDF
                        </a>
                        <a
                          href={job.file_url}
                          download={`stockforge-${job.report_type}-${job.id}.pdf`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </a>
                      </>
                    ) : (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {job.status === "failed"
                          ? "Unavailable"
                          : "Worker processing..."}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
