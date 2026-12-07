import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Product, Warehouse } from "@/types/api";

interface TransferStockModalProps {
  open: boolean;
  warehouses: Warehouse[];
  products: Product[];
  defaultFromWarehouseId?: string | null;
  onClose: () => void;
}

export function TransferStockModal({
  open,
  warehouses,
  products,
  defaultFromWarehouseId,
  onClose,
}: TransferStockModalProps) {
  const queryClient = useQueryClient();

  const [productId, setProductId] = useState("");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [quantity, setQuantity] = useState(5);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    const initialFrom =
      defaultFromWarehouseId &&
      warehouses.some((w) => w.id === defaultFromWarehouseId)
        ? defaultFromWarehouseId
        : (warehouses[0]?.id ?? "");

    const initialTo =
      warehouses.find((w) => w.id !== initialFrom)?.id ?? "";

    setFromId(initialFrom);
    setToId(initialTo);
    setProductId(products[0]?.id ?? "");
    setQuantity(5);
    setNote("");
  }, [open, defaultFromWarehouseId, warehouses, products]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId]
  );

  const fromWarehouse = useMemo(
    () => warehouses.find((w) => w.id === fromId) ?? null,
    [warehouses, fromId]
  );

  const toWarehouse = useMemo(
    () => warehouses.find((w) => w.id === toId) ?? null,
    [warehouses, toId]
  );

  const sourceQty = useMemo(() => {
    if (!selectedProduct || !fromId) return 0;
    return (
      selectedProduct.levels.find((l) => l.warehouse_id === fromId)?.quantity ??
      0
    );
  }, [selectedProduct, fromId]);

  const destQty = useMemo(() => {
    if (!selectedProduct || !toId) return 0;
    return (
      selectedProduct.levels.find((l) => l.warehouse_id === toId)?.quantity ?? 0
    );
  }, [selectedProduct, toId]);

  const sameWarehouse = Boolean(fromId && toId && fromId === toId);
  const insufficient = quantity > sourceQty;
  const invalidQty = quantity <= 0;
  const canSubmit =
    Boolean(productId && fromId && toId) &&
    !sameWarehouse &&
    !insufficient &&
    !invalidQty;

  const transferMutation = useMutation({
    mutationFn: api.inventory.transfer,
    onSuccess: () => {
      toast.success(
        `Transferred ${quantity} x ${selectedProduct?.sku ?? "SKU"} from ${fromWarehouse?.code ?? "SRC"} -> ${toWarehouse?.code ?? "DST"}`
      );
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["movements"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Transfer failed");
    },
  });

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    transferMutation.mutate({
      product_id: productId,
      from_warehouse_id: fromId,
      to_warehouse_id: toId,
      quantity,
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 text-emerald-500">
              <ArrowLeftRight className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Atomic Inter-Warehouse Transfer
              </h2>
              <p className="text-xs text-muted-foreground">
                Moves stock in one locked transaction and logs paired ledger
                entries.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Product Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Select Product SKU
            </label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.name} (Total: {p.total_quantity})
                </option>
              ))}
            </select>
          </div>

          {/* Source & Destination Warehouses */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                From Warehouse (Source)
              </label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                To Warehouse (Destination)
              </label>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Transfer Impact Preview */}
          <div className="rounded-xl border border-border bg-background/80 p-3.5">
            <div className="grid grid-cols-3 items-center gap-2 text-center">
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="font-mono text-[10px] text-muted-foreground">
                  {fromWarehouse?.code ?? "SRC"}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                  {sourceQty}{" "}
                  <span
                    className={cn(
                      "text-xs",
                      insufficient ? "text-rose-500" : "text-amber-500"
                    )}
                  >
                    -&gt; {sourceQty - quantity}
                  </span>
                </p>
              </div>

              <div className="flex flex-col items-center justify-center text-emerald-500">
                <ArrowRight className="h-4 w-4" />
                <span className="font-mono text-[11px] font-semibold mt-0.5">
                  {quantity} units
                </span>
              </div>

              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="font-mono text-[10px] text-muted-foreground">
                  {toWarehouse?.code ?? "DST"}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                  {destQty}{" "}
                  <span className="text-xs text-emerald-500">
                    -&gt; {destQty + quantity}
                  </span>
                </p>
              </div>
            </div>

            {sameWarehouse && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-rose-500">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Source and destination warehouses must be different.
              </p>
            )}
            {!sameWarehouse && insufficient && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs text-rose-500">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Only {sourceQty} units available in {fromWarehouse?.code ?? "source"}.
              </p>
            )}
          </div>

          {/* Quantity & Reference Note */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Units to Move
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Manifest / Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Regional rebalance, Truck #14..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit || transferMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {transferMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowLeftRight className="h-3.5 w-3.5" />
              )}
              Execute Transfer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
