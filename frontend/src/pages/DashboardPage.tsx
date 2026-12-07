import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  DollarSign,
  PackagePlus,
  RefreshCw,
  ScanBarcode,
  CheckCircle2,
  MailCheck,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn, formatCurrency } from "@/lib/utils";
import {
  VelocityAreaChart,
  WarehouseValuationChart,
} from "@/components/charts/StockCharts";
import type { LowStockWatchItem } from "@/types/api";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const [restockingKey, setRestockingKey] = useState<string | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["dashboard-analytics"],
    queryFn: api.analytics.dashboard,
  });

  const restockMutation = useMutation({
    mutationFn: (item: LowStockWatchItem) => {
      const restockQty = Math.max(item.reorder_threshold * 2 - item.quantity, 20);
      return api.inventory.scan({
        barcode: item.barcode,
        warehouse_id: item.warehouse_id,
        action: "IN",
        quantity: restockQty,
        note: "Quick restock from Executive Dashboard",
      });
    },
    onSuccess: (res) => {
      toast.success(
        `Restocked ${res.product.sku} (+${res.movement.delta} units) -> ${res.new_quantity} in stock`
      );
      void queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      void queryClient.invalidateQueries({ queryKey: ["movements"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Restock failed");
    },
    onSettled: () => {
      setRestockingKey(null);
    },
  });

  const handleQuickRestock = (item: LowStockWatchItem) => {
    setRestockingKey(`${item.product_id}_${item.warehouse_id}`);
    restockMutation.mutate(item);
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-64 rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-border bg-card" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 h-80 rounded-xl border border-border bg-card" />
          <div className="h-80 rounded-xl border border-border bg-card" />
        </div>
      </div>
    );
  }

  const kpiCards = [
    {
      label: "Total Inventory Valuation",
      value: formatCurrency(data.kpis.total_valuation),
      sub: "Across all active warehouses",
      icon: DollarSign,
      accent: "text-emerald-500 bg-emerald-500/12 border-emerald-500/25",
    },
    {
      label: "Active SKUs",
      value: String(data.kpis.active_skus),
      sub: "Tracked with unique barcodes",
      icon: Boxes,
      accent: "text-sky-500 bg-sky-500/12 border-sky-500/25",
    },
    {
      label: "Low-Stock Alerts",
      value: String(data.kpis.low_stock_count),
      sub:
        data.kpis.low_stock_count > 0
          ? "Items at or below reorder threshold"
          : "All stock levels healthy",
      icon: AlertTriangle,
      accent:
        data.kpis.low_stock_count > 0
          ? "text-amber-500 bg-amber-500/12 border-amber-500/30"
          : "text-emerald-500 bg-emerald-500/12 border-emerald-500/25",
      highlight: data.kpis.low_stock_count > 0,
    },
    {
      label: "24-Hour Scan Volume",
      value: String(data.kpis.scans_24h),
      sub: "Atomic ledger movements logged",
      icon: Activity,
      accent: "text-violet-400 bg-violet-500/12 border-violet-500/25",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Executive Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Live warehouse valuation, 14-day movement velocity, and automated
            low-stock watch.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => void refetch()}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
            />
            Refresh
          </button>
          <Link
            to="/scanner"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <ScanBarcode className="h-4 w-4" />
            Launch Scan Station
          </Link>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={cn(
                "rounded-xl border bg-card p-5 transition-colors",
                card.highlight
                  ? "border-amber-500/40"
                  : "border-border hover:border-emerald-500/30"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {card.label}
                  </p>
                  <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-foreground">
                    {card.value}
                  </p>
                </div>
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border",
                    card.accent
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                14-Day Stock Velocity
              </h2>
              <p className="text-xs text-muted-foreground">
                Daily units received vs. dispatched across tenant warehouses
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Stock In
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Stock Out
              </span>
            </div>
          </div>
          <VelocityAreaChart data={data.velocity_14d} />
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-foreground">
              Valuation by Warehouse
            </h2>
            <p className="text-xs text-muted-foreground">
              Current on-hand capital distribution
            </p>
          </div>
          {data.warehouse_distribution.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center text-xs text-muted-foreground">
              No warehouse inventory yet.
            </div>
          ) : (
            <WarehouseValuationChart data={data.warehouse_distribution} />
          )}
        </div>
      </div>

      {/* Actionable Bottom Row: Low-Stock Watchlist + Recent Movements */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Low-Stock Watchlist */}
        <div className="rounded-xl border border-border bg-card p-5 flex flex-col">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                Low-Stock Watchlist
                {data.low_stock_items.length > 0 && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-500">
                    {data.low_stock_items.length}
                  </span>
                )}
              </h2>
              <p className="text-xs text-muted-foreground">
                SKUs at or below reorder threshold with Celery alert status
              </p>
            </div>
            <Link
              to="/inventory"
              className="text-xs font-medium text-emerald-500 hover:text-emerald-400"
            >
              View catalog
            </Link>
          </div>

          {data.low_stock_items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
              <p className="text-sm font-medium text-foreground">
                Zero Low-Stock Breaches
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Every SKU across your warehouses is safely above threshold.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.low_stock_items.map((item) => {
                const key = `${item.product_id}_${item.warehouse_id}`;
                const busy = restockingKey === key;
                const pct = Math.min(
                  100,
                  Math.round((item.quantity / Math.max(item.reorder_threshold, 1)) * 100)
                );

                return (
                  <div
                    key={key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-background/70 p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                          {item.sku}
                        </span>
                        <span className="text-xs font-medium text-foreground truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                        <span>{item.warehouse_name}</span>
                        {item.alert_sent && (
                          <span className="inline-flex items-center gap-1 text-emerald-500 font-mono">
                            <MailCheck className="h-3 w-3" />
                            Alert sent
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 pt-0.5">
                        <div className="h-1.5 flex-1 max-w-[160px] rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-amber-500 font-semibold">
                          {item.quantity} / {item.reorder_threshold}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleQuickRestock(item)}
                      disabled={busy}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-500 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      {busy ? "Restocking..." : "Quick Restock"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Movements Feed */}
        <div className="rounded-xl border border-border bg-card p-5 flex flex-col">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Recent Audit Movements
              </h2>
              <p className="text-xs text-muted-foreground">
                Latest scans, transfers, and adjustments
              </p>
            </div>
            <Link
              to="/movements"
              className="text-xs font-medium text-emerald-500 hover:text-emerald-400"
            >
              Full ledger
            </Link>
          </div>

          {data.recent_movements.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-xs text-muted-foreground">
              No movements recorded for this tenant yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.recent_movements.map((mv) => {
                const isPositive = mv.delta >= 0;
                return (
                  <div
                    key={mv.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                          isPositive
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-500"
                            : "border-amber-500/25 bg-amber-500/10 text-amber-500"
                        )}
                      >
                        {isPositive ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          <span className="font-mono text-muted-foreground mr-1.5">
                            {mv.product_sku}
                          </span>
                          {mv.product_name}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {mv.warehouse_name} | {timeAgo(mv.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={cn(
                          "font-mono text-xs font-semibold",
                          isPositive ? "text-emerald-500" : "text-amber-500"
                        )}
                      >
                        {isPositive ? `+${mv.delta}` : mv.delta}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {mv.movement_type}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
