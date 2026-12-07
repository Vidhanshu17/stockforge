import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { MovementType, StockMovement } from "@/types/api";

type TypeFilter = "ALL" | MovementType;

const TYPE_STYLES: Record<
  MovementType,
  { label: string; badgeClass: string; icon: typeof ArrowDownLeft }
> = {
  IN: {
    label: "Stock IN",
    badgeClass: "border-emerald-500/30 bg-emerald-500/12 text-emerald-500",
    icon: ArrowDownLeft,
  },
  OUT: {
    label: "Stock OUT",
    badgeClass: "border-amber-500/30 bg-amber-500/12 text-amber-500",
    icon: ArrowUpRight,
  },
  TRANSFER: {
    label: "Transfer",
    badgeClass: "border-sky-500/30 bg-sky-500/12 text-sky-400",
    icon: ArrowLeftRight,
  },
  ADJUSTMENT: {
    label: "Adjustment",
    badgeClass: "border-violet-500/30 bg-violet-500/12 text-violet-400",
    icon: SlidersHorizontal,
  },
};

function formatTimestamp(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  };
}

function escapeCsvCell(value: string | number | null): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function MovementsPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [warehouseFilter, setWarehouseFilter] = useState("ALL");

  const {
    data: movements = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["movements"],
    queryFn: api.inventory.movements,
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ["warehouses"],
    queryFn: api.warehouses.list,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== "ALL" && m.movement_type !== typeFilter) return false;
      if (warehouseFilter !== "ALL" && m.warehouse_id !== warehouseFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.product_sku.toLowerCase().includes(q) ||
        m.product_name.toLowerCase().includes(q) ||
        m.warehouse_name.toLowerCase().includes(q) ||
        m.actor_email.toLowerCase().includes(q) ||
        (m.note ?? "").toLowerCase().includes(q)
      );
    });
  }, [movements, search, typeFilter, warehouseFilter]);

  const metrics = useMemo(() => {
    let unitsIn = 0;
    let unitsOut = 0;
    for (const m of filtered) {
      if (m.delta > 0) unitsIn += m.delta;
      if (m.delta < 0) unitsOut += Math.abs(m.delta);
    }
    return {
      totalEvents: filtered.length,
      unitsIn,
      unitsOut,
      netFlow: unitsIn - unitsOut,
    };
  }, [filtered]);

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error("No ledger entries to export.");
      return;
    }

    const headers = [
      "Timestamp (ISO)",
      "Movement ID",
      "Type",
      "SKU",
      "Product Name",
      "Warehouse",
      "Delta",
      "Actor Email",
      "Note",
    ];

    const lines = [
      headers.join(","),
      ...filtered.map((m) =>
        [
          m.created_at,
          m.id,
          m.movement_type,
          m.product_sku,
          m.product_name,
          m.warehouse_name,
          m.delta,
          m.actor_email,
          m.note ?? "",
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stockforge-audit-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} ledger rows to CSV`);
  };

  const columns = useMemo<ColumnDef<StockMovement>[]>(
    () => [
      {
        accessorKey: "created_at",
        header: "Timestamp",
        cell: ({ row }) => {
          const { date, time } = formatTimestamp(row.original.created_at);
          return (
            <div className="whitespace-nowrap font-mono">
              <p className="text-xs font-medium text-foreground">{date}</p>
              <p className="text-[11px] text-muted-foreground">{time}</p>
            </div>
          );
        },
      },
      {
        accessorKey: "movement_type",
        header: "Type",
        cell: ({ row }) => {
          const meta = TYPE_STYLES[row.original.movement_type];
          const Icon = meta.icon;
          return (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] font-semibold whitespace-nowrap",
                meta.badgeClass
              )}
            >
              <Icon className="h-3 w-3" />
              {meta.label}
            </span>
          );
        },
      },
      {
        accessorKey: "product_sku",
        header: "Product / SKU",
        cell: ({ row }) => (
          <div className="min-w-[190px]">
            <p className="text-xs font-medium text-foreground">
              {row.original.product_name}
            </p>
            <span className="mt-0.5 inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
              {row.original.product_sku}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "warehouse_name",
        header: "Warehouse",
        cell: ({ row }) => (
          <span className="text-xs text-foreground whitespace-nowrap">
            {row.original.warehouse_name}
          </span>
        ),
      },
      {
        accessorKey: "delta",
        header: "Delta",
        cell: ({ row }) => {
          const d = row.original.delta;
          return (
            <span
              className={cn(
                "font-mono text-xs font-semibold whitespace-nowrap",
                d > 0
                  ? "text-emerald-500"
                  : d < 0
                    ? "text-amber-500"
                    : "text-muted-foreground"
              )}
            >
              {d > 0 ? `+${d}` : d} units
            </span>
          );
        },
      },
      {
        accessorKey: "actor_email",
        header: "Operator",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
            {row.original.actor_email}
          </span>
        ),
      },
      {
        accessorKey: "note",
        header: "Audit Note",
        cell: ({ row }) => (
          <p className="max-w-[240px] truncate text-xs text-muted-foreground" title={row.original.note ?? ""}>
            {row.original.note || "-"}
          </p>
        ),
      },
    ],
    []
  );

  const table = useReactTable({
    data: filtered,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 12 },
    },
  });

  const filterPills: Array<{ id: TypeFilter; label: string }> = [
    { id: "ALL", label: "All Events" },
    { id: "IN", label: "Stock IN" },
    { id: "OUT", label: "Stock OUT" },
    { id: "TRANSFER", label: "Transfers" },
    { id: "ADJUSTMENT", label: "Adjustments" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Stock Audit Ledger
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
              <ShieldCheck className="h-3 w-3" />
              APPEND-ONLY
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Immutable chronological log of every barcode scan, inter-warehouse
            transfer, and cycle adjustment.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Logged Movements</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {metrics.totalEvents}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total Inbound Units</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-500">
            +{metrics.unitsIn.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total Outbound Units</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-500">
            -{metrics.unitsOut.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Net Unit Flow</p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-semibold",
              metrics.netFlow >= 0 ? "text-emerald-500" : "text-amber-500"
            )}
          >
            {metrics.netFlow >= 0
              ? `+${metrics.netFlow.toLocaleString()}`
              : metrics.netFlow.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Filters Card */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-7 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by SKU, product, operator email, or audit note..."
              className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.code}] {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
          {filterPills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setTypeFilter(pill.id)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                typeFilter === pill.id
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Data Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            Loading tenant audit ledger...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <History className="mx-auto h-8 w-8 text-muted-foreground opacity-60" />
            <p className="text-sm font-medium text-foreground">
              No audit movements match your filters
            </p>
            <p className="text-xs text-muted-foreground">
              Scan a barcode or transfer stock between warehouses to generate
              ledger entries.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <tr
                      key={headerGroup.id}
                      className="border-b border-border bg-muted/40"
                    >
                      {headerGroup.headers.map((header) => (
                        <th
                          key={header.id}
                          className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap"
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-border">
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3 align-middle">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span className="font-mono">
                Page {table.getState().pagination.pageIndex + 1} of{" "}
                {Math.max(table.getPageCount(), 1)} ({filtered.length} entries)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
