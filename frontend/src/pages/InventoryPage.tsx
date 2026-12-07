import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Package,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn, formatCurrency } from "@/lib/utils";
import { ProductDrawer } from "@/components/inventory/ProductDrawer";
import type { Product } from "@/types/api";

interface CatalogRow {
  product: Product;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit_cost: number;
  reorder_threshold: number;
  display_qty: number;
  display_value: number;
  is_low: boolean;
  warehouse_sites: number;
}

export function InventoryPage() {
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "display_qty", desc: false },
  ]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: api.products.list,
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ["warehouses"],
    queryFn: api.warehouses.list,
  });

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return Array.from(set).sort();
  }, [products]);

  const rows: CatalogRow[] = useMemo(() => {
    const q = search.trim().toLowerCase();

    return products
      .map((product) => {
        const specificLevel =
          warehouseFilter === "ALL"
            ? null
            : product.levels.find((l) => l.warehouse_id === warehouseFilter);

        const display_qty =
          warehouseFilter === "ALL"
            ? product.total_quantity
            : (specificLevel?.quantity ?? 0);

        const is_low =
          warehouseFilter === "ALL"
            ? product.is_low_stock
            : display_qty <= product.reorder_threshold;

        return {
          product,
          sku: product.sku,
          barcode: product.barcode,
          name: product.name,
          category: product.category,
          unit_cost: product.unit_cost,
          reorder_threshold: product.reorder_threshold,
          display_qty,
          display_value: display_qty * product.unit_cost,
          is_low,
          warehouse_sites: product.levels.length,
        };
      })
      .filter((row) => {
        if (categoryFilter !== "ALL" && row.category !== categoryFilter) {
          return false;
        }
        if (lowStockOnly && !row.is_low) {
          return false;
        }
        if (!q) return true;
        return (
          row.sku.toLowerCase().includes(q) ||
          row.barcode.toLowerCase().includes(q) ||
          row.name.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q)
        );
      });
  }, [products, search, warehouseFilter, categoryFilter, lowStockOnly]);

  const summary = useMemo(() => {
    let units = 0;
    let value = 0;
    let lowCount = 0;
    for (const r of rows) {
      units += r.display_qty;
      value += r.display_value;
      if (r.is_low) lowCount += 1;
    }
    return { count: rows.length, units, value, lowCount };
  }, [rows]);

  const copyBarcode = (code: string) => {
    void navigator.clipboard.writeText(code);
    toast.success(`Copied barcode ${code}`);
  };

  const openCreate = () => {
    setEditingProduct(null);
    setDrawerOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setDrawerOpen(true);
  };

  const columns = useMemo<ColumnDef<CatalogRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Product / SKU",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-[200px]">
              <p className="text-sm font-medium text-foreground leading-snug">
                {item.name}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                  {item.sku}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {item.warehouse_sites} site
                  {item.warehouse_sites === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "barcode",
        header: "Barcode",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => copyBarcode(row.original.barcode)}
            title="Copy barcode"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs text-muted-foreground hover:border-emerald-500/40 hover:text-foreground transition-colors cursor-pointer"
          >
            <span>{row.original.barcode}</span>
            <Copy className="h-3 w-3 opacity-70" />
          </button>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => (
          <span className="inline-flex rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs text-foreground">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: "unit_cost",
        header: "Unit Cost",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground">
            {formatCurrency(row.original.unit_cost)}
          </span>
        ),
      },
      {
        accessorKey: "display_qty",
        header: "Stock Health",
        cell: ({ row }) => {
          const item = row.original;
          const target = Math.max(item.reorder_threshold * 2, 1);
          const pct = Math.min(100, Math.round((item.display_qty / target) * 100));

          return (
            <div className="min-w-[140px] space-y-1">
              <div className="flex items-center justify-between text-xs font-mono">
                <span
                  className={cn(
                    "font-semibold",
                    item.is_low ? "text-amber-500" : "text-emerald-500"
                  )}
                >
                  {item.display_qty} units
                </span>
                <span className="text-[10px] text-muted-foreground">
                  min {item.reorder_threshold}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    item.is_low ? "bg-amber-500" : "bg-emerald-500"
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {item.is_low && (
                <p className="inline-flex items-center gap-1 text-[10px] font-mono font-medium text-amber-500">
                  <AlertTriangle className="h-3 w-3" />
                  LOW STOCK
                </p>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "display_value",
        header: "Valuation",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-foreground">
            {formatCurrency(row.original.display_value)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => openEdit(row.original.product)}
              className="rounded-lg border border-border bg-background p-1.5 text-muted-foreground hover:border-emerald-500/40 hover:text-foreground transition-colors cursor-pointer"
              title="Edit SKU & inspect warehouses"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <Link
              to="/scanner"
              className="rounded-lg border border-border bg-background p-1.5 text-muted-foreground hover:border-emerald-500/40 hover:text-emerald-500 transition-colors"
              title="Open in Scan Station"
            >
              <ScanBarcode className="h-3.5 w-3.5" />
            </Link>
          </div>
        ),
      },
    ],
    []
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 8 },
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Inventory Catalog
          </h1>
          <p className="text-sm text-muted-foreground">
            Search barcoded SKUs, filter by warehouse or low-stock breach, and
            manage thresholds.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Product SKU
        </button>
      </div>

      {/* Compact Filter & Summary Bar */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by SKU, barcode, name, or category..."
              className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Warehouses (Combined)</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.code}] {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => setLowStockOnly((prev) => !prev)}
              className={cn(
                "flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                lowStockOnly
                  ? "border-amber-500 bg-amber-500/15 text-amber-500"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Low Stock Only
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span>
              SKUs: <strong className="text-foreground">{summary.count}</strong>
            </span>
            <span>
              Units: <strong className="text-foreground">{summary.units}</strong>
            </span>
            <span>
              Low Stock:{" "}
              <strong
                className={
                  summary.lowCount > 0 ? "text-amber-500" : "text-emerald-500"
                }
              >
                {summary.lowCount}
              </strong>
            </span>
          </div>
          <span className="font-mono">
            Filtered Valuation:{" "}
            <strong className="text-emerald-500">
              {formatCurrency(summary.value)}
            </strong>
          </span>
        </div>
      </div>

      {/* TanStack Data Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            Loading tenant inventory catalog...
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Package className="mx-auto h-8 w-8 text-muted-foreground opacity-60" />
            <p className="text-sm font-medium text-foreground">
              No matching SKUs found
            </p>
            <p className="text-xs text-muted-foreground">
              Adjust your search/filters or add a new product to this tenant.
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
                      {headerGroup.headers.map((header) => {
                        const canSort = header.column.getCanSort();
                        return (
                          <th
                            key={header.id}
                            className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                          >
                            {header.isPlaceholder ? null : canSort ? (
                              <button
                                type="button"
                                onClick={header.column.getToggleSortingHandler()}
                                className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
                              >
                                {flexRender(
                                  header.column.columnDef.header,
                                  header.getContext()
                                )}
                                <ArrowUpDown className="h-3 w-3 opacity-60" />
                              </button>
                            ) : (
                              flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )
                            )}
                          </th>
                        );
                      })}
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
                        <td key={cell.id} className="px-4 py-3.5 align-middle">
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
                {Math.max(table.getPageCount(), 1)}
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

      {/* Slide-Over Create / Edit Product Drawer */}
      <ProductDrawer
        open={drawerOpen}
        product={editingProduct}
        warehouses={warehouses}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
