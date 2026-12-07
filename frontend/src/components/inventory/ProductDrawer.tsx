import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  AlertTriangle,
  Loader2,
  MailCheck,
  Package,
  RefreshCw,
  Save,
  Warehouse as WarehouseIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Product, Warehouse } from "@/types/api";

interface ProductDrawerProps {
  open: boolean;
  product: Product | null;
  warehouses: Warehouse[];
  onClose: () => void;
}

const createSchema = z.object({
  sku: z.string().trim().min(2, "SKU is required (min 2 chars)"),
  barcode: z.string().trim().min(4, "Barcode must be at least 4 characters"),
  name: z.string().trim().min(2, "Product name is required"),
  category: z.string().trim().min(2, "Category is required"),
  unit_cost: z.number().min(0, "Unit cost cannot be negative"),
  reorder_threshold: z.number().int().min(0, "Threshold must be 0 or higher"),
  initial_warehouse_id: z.string().optional(),
  initial_quantity: z.number().int().min(0, "Initial quantity must be 0 or higher"),
});

const editSchema = z.object({
  name: z.string().trim().min(2, "Product name is required"),
  category: z.string().trim().min(2, "Category is required"),
  unit_cost: z.number().min(0, "Unit cost cannot be negative"),
  reorder_threshold: z.number().int().min(0, "Threshold must be 0 or higher"),
});

function generateRandomBarcode(): string {
  let digits = "890";
  for (let i = 0; i < 10; i++) {
    digits += Math.floor(Math.random() * 10).toString();
  }
  return digits;
}

export function ProductDrawer({
  open,
  product,
  warehouses,
  onClose,
}: ProductDrawerProps) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(product);

  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Hardware");
  const [unitCost, setUnitCost] = useState("25.00");
  const [threshold, setThreshold] = useState("20");
  const [initialWarehouseId, setInitialWarehouseId] = useState("");
  const [initialQty, setInitialQty] = useState("50");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (product) {
      setSku(product.sku);
      setBarcode(product.barcode);
      setName(product.name);
      setCategory(product.category);
      setUnitCost(String(product.unit_cost));
      setThreshold(String(product.reorder_threshold));
    } else {
      setSku("");
      setBarcode(generateRandomBarcode());
      setName("");
      setCategory("Hardware");
      setUnitCost("25.00");
      setThreshold("20");
      setInitialWarehouseId(warehouses[0]?.id ?? "");
      setInitialQty("50");
    }
  }, [open, product, warehouses]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["products"] });
    void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
    void queryClient.invalidateQueries({ queryKey: ["movements"] });
  };

  const createMutation = useMutation({
    mutationFn: api.products.create,
    onSuccess: (created) => {
      toast.success(`Added ${created.sku} to tenant catalog`);
      invalidateAll();
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to create product");
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      payload: {
        name: string;
        category: string;
        unit_cost: number;
        reorder_threshold: number;
      };
    }) => api.products.update(vars.id, vars.payload),
    onSuccess: (updated) => {
      toast.success(`Updated ${updated.sku}`);
      invalidateAll();
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to update product");
    },
  });

  if (!open) return null;

  const busy = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    if (isEdit && product) {
      const parsed = editSchema.safeParse({
        name,
        category,
        unit_cost: Number(unitCost),
        reorder_threshold: Number(threshold),
      });
      if (!parsed.success) {
        const nextErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "");
          if (key) nextErrors[key] = issue.message;
        }
        setErrors(nextErrors);
        return;
      }
      updateMutation.mutate({ id: product.id, payload: parsed.data });
      return;
    }

    const parsed = createSchema.safeParse({
      sku,
      barcode,
      name,
      category,
      unit_cost: Number(unitCost),
      reorder_threshold: Number(threshold),
      initial_warehouse_id: initialWarehouseId || undefined,
      initial_quantity: Number(initialQty),
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    createMutation.mutate(parsed.data);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 text-emerald-500">
              <Package className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {isEdit ? `Edit ${product?.sku}` : "New Catalog Product"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isEdit
                  ? "Update unit cost, reorder threshold, and inspect warehouse stock."
                  : "Register a unique tenant SKU and barcode with initial stock."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
        >
          {/* SKU & Barcode */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                SKU Code
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                disabled={isEdit}
                placeholder="APX-BOX-500"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-60 focus:border-emerald-500 focus:outline-none"
              />
              {errors.sku && (
                <p className="text-xs text-rose-500">{errors.sku}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Barcode (EAN / UPC)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  disabled={isEdit}
                  placeholder="8901234560099"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-60 focus:border-emerald-500 focus:outline-none"
                />
                {!isEdit && (
                  <button
                    type="button"
                    onClick={() => setBarcode(generateRandomBarcode())}
                    title="Generate random barcode"
                    className="rounded-lg border border-border bg-background px-2.5 text-muted-foreground hover:border-emerald-500/40 hover:text-foreground cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
              </div>
              {errors.barcode && (
                <p className="text-xs text-rose-500">{errors.barcode}</p>
              )}
            </div>
          </div>

          {/* Product Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Product Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Industrial Thermal Printer Roll (4x6)"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none"
            />
            {errors.name && (
              <p className="text-xs text-rose-500">{errors.name}</p>
            )}
          </div>

          {/* Category, Unit Cost & Threshold */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Packaging"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              />
              {errors.category && (
                <p className="text-xs text-rose-500">{errors.category}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Unit Cost ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              />
              {errors.unit_cost && (
                <p className="text-xs text-rose-500">{errors.unit_cost}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Reorder Alert
              </label>
              <input
                type="number"
                min="0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              />
              {errors.reorder_threshold && (
                <p className="text-xs text-rose-500">
                  {errors.reorder_threshold}
                </p>
              )}
            </div>
          </div>

          {/* Create Mode: Initial Warehouse & Quantity */}
          {!isEdit && (
            <div className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Initial Stock Allocation
              </p>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] text-muted-foreground">
                    Starting Warehouse
                  </label>
                  <select
                    value={initialWarehouseId}
                    onChange={(e) => setInitialWarehouseId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        [{w.code}] {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] text-muted-foreground">
                    Opening Units
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={initialQty}
                    onChange={(e) => setInitialQty(e.target.value)}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm text-foreground focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Edit Mode: Live Stock Distribution Across Warehouses */}
          {isEdit && product && (
            <div className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <WarehouseIcon className="h-3.5 w-3.5 text-emerald-500" />
                  Stock Breakdown by Warehouse
                </p>
                <span className="font-mono text-xs font-semibold text-foreground">
                  Total: {product.total_quantity}
                </span>
              </div>

              {product.levels.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No stock recorded in any warehouse yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {product.levels.map((lvl) => {
                    const low = lvl.quantity <= product.reorder_threshold;
                    return (
                      <div
                        key={lvl.warehouse_id}
                        className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">
                            {lvl.warehouse_name}
                          </p>
                          {lvl.low_stock_notified_at && (
                            <p className="flex items-center gap-1 text-[10px] font-mono text-emerald-500 mt-0.5">
                              <MailCheck className="h-3 w-3" />
                              Low-stock alert dispatched
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {low && (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          )}
                          <span
                            className={cn(
                              "font-mono font-semibold",
                              low ? "text-amber-500" : "text-emerald-500"
                            )}
                          >
                            {lvl.quantity} units
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isEdit ? "Save Changes" : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
