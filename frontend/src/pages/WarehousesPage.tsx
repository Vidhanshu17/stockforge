import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  DollarSign,
  MapPin,
  Plus,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatCurrency } from "@/lib/utils";
import { CreateWarehouseModal } from "@/components/warehouses/CreateWarehouseModal";
import { TransferStockModal } from "@/components/warehouses/TransferStockModal";

export function WarehousesPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferFromId, setTransferFromId] = useState<string | null>(null);

  const { data: warehouses = [], isLoading } = useQuery({
    queryKey: ["warehouses"],
    queryFn: api.warehouses.list,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: api.products.list,
  });

  const totals = useMemo(() => {
    return warehouses.reduce(
      (acc, w) => ({
        units: acc.units + w.total_units,
        valuation: acc.valuation + w.total_valuation,
        lowStock: acc.lowStock + w.low_stock_count,
      }),
      { units: 0, valuation: 0, lowStock: 0 }
    );
  }, [warehouses]);

  const openTransfer = (fromId: string | null = null) => {
    setTransferFromId(fromId);
    setTransferOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Warehouses &amp; Transfers
          </h1>
          <p className="text-sm text-muted-foreground">
            Monitor site-level stock valuation and move inventory atomically
            between facilities.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openTransfer(null)}
            disabled={warehouses.length < 2 || products.length === 0}
            title={
              warehouses.length < 2
                ? "Add at least 2 warehouses to enable transfers"
                : "Transfer stock between warehouses"
            }
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-500 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Transfer Stock
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Warehouse
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Active Facilities</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
              {warehouses.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-500/25 bg-sky-500/10 text-sky-400">
            <WarehouseIcon className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Total On-Hand Units</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
              {totals.units.toLocaleString()}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-400">
            <Boxes className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Combined Valuation</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-500">
              {formatCurrency(totals.valuation)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-500">
            <DollarSign className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Warehouse Cards Grid */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-xl border border-border bg-card"
            />
          ))}
        </div>
      ) : warehouses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center space-y-2">
          <WarehouseIcon className="mx-auto h-8 w-8 text-muted-foreground opacity-60" />
          <p className="text-sm font-medium text-foreground">
            No warehouses configured yet
          </p>
          <p className="text-xs text-muted-foreground">
            Create your first warehouse site to begin tracking multi-location
            inventory.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {warehouses.map((wh) => {
            const sharePct =
              totals.valuation > 0
                ? Math.round((wh.total_valuation / totals.valuation) * 100)
                : 0;

            return (
              <div
                key={wh.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 hover:border-emerald-500/40 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-500">
                          {wh.code}
                        </span>
                        {wh.low_stock_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-500">
                            <AlertTriangle className="h-3 w-3" />
                            {wh.low_stock_count} LOW
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-base font-semibold text-foreground truncate">
                        {wh.name}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {wh.location}
                      </p>
                    </div>
                  </div>

                  {/* Site Metrics */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-background/70 p-3">
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground">
                        SKUs
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                        {wh.total_skus}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground">
                        Units
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                        {wh.total_units}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground">
                        Low Stock
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 font-mono text-sm font-semibold",
                          wh.low_stock_count > 0
                            ? "text-amber-500"
                            : "text-emerald-500"
                        )}
                      >
                        {wh.low_stock_count}
                      </p>
                    </div>
                  </div>

                  {/* Valuation Share Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Site Valuation
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        {formatCurrency(wh.total_valuation)}{" "}
                        <span className="text-muted-foreground font-normal">
                          ({sharePct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${sharePct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Card Footer Action */}
                <div className="mt-5 pt-4 border-t border-border flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    ID: {wh.id.slice(0, 12)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openTransfer(wh.id)}
                    disabled={warehouses.length < 2 || wh.total_units === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:border-emerald-500/40 hover:text-emerald-500 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Transfer Out
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CreateWarehouseModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      <TransferStockModal
        open={transferOpen}
        warehouses={warehouses}
        products={products}
        defaultFromWarehouseId={transferFromId}
        onClose={() => setTransferOpen(false)}
      />
    </div>
  );
}
