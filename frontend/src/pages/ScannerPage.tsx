import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Keyboard,
  Loader2,
  Minus,
  Plus,
  ScanBarcode,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Warehouse as WarehouseIcon,
  MailWarning,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn, formatCurrency } from "@/lib/utils";
import { playScanSound } from "@/lib/sound";
import { CameraScanner } from "@/components/scanner/CameraScanner";
import type { ScanResponse } from "@/types/api";

type ScanAction = "IN" | "OUT" | "ADJUSTMENT";

interface SessionScanEntry {
  id: string;
  time: string;
  sku: string;
  name: string;
  warehouseCode: string;
  action: ScanAction;
  delta: number;
  prevQty: number;
  newQty: number;
  alertTriggered: boolean;
}

export function ScannerPage() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [warehouseId, setWarehouseId] = useState("");
  const [action, setAction] = useState<ScanAction>("OUT");
  const [barcode, setBarcode] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [autoSubmitCamera, setAutoSubmitCamera] = useState(true);
  const [muted, setMuted] = useState(false);
  const [sessionLog, setSessionLog] = useState<SessionScanEntry[]>([]);

  const { data: warehouses = [], isLoading: whLoading } = useQuery({
    queryKey: ["warehouses"],
    queryFn: api.warehouses.list,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: api.products.list,
  });

  // Default to the first warehouse once loaded
  useEffect(() => {
    if (!warehouseId && warehouses.length > 0) {
      setWarehouseId(warehouses[0].id);
    }
  }, [warehouses, warehouseId]);

  const activeWarehouse = useMemo(
    () => warehouses.find((w) => w.id === warehouseId) ?? null,
    [warehouses, warehouseId]
  );

  // Instant local lookup for matched product preview
  const matchedProduct = useMemo(() => {
    const query = barcode.trim().toLowerCase();
    if (!query) return null;
    return (
      products.find(
        (p) =>
          p.barcode.toLowerCase() === query || p.sku.toLowerCase() === query
      ) ?? null
    );
  }, [products, barcode]);

  const currentWarehouseQty = useMemo(() => {
    if (!matchedProduct || !warehouseId) return 0;
    const lvl = matchedProduct.levels.find((l) => l.warehouse_id === warehouseId);
    return lvl?.quantity ?? 0;
  }, [matchedProduct, warehouseId]);

  const projectedQty = useMemo(() => {
    if (action === "IN") return currentWarehouseQty + quantity;
    if (action === "OUT") return currentWarehouseQty - quantity;
    return Math.max(0, quantity);
  }, [action, currentWarehouseQty, quantity]);

  const wouldConflict = action === "OUT" && projectedQty < 0;
  const wouldBreachThreshold =
    matchedProduct !== null &&
    !wouldConflict &&
    projectedQty <= matchedProduct.reorder_threshold;

  const scanMutation = useMutation({
    mutationFn: (vars: {
      code: string;
      whId: string;
      act: ScanAction;
      qty: number;
      memo: string;
    }) =>
      api.inventory.scan({
        barcode: vars.code,
        warehouse_id: vars.whId,
        action: vars.act,
        quantity: vars.qty,
        note: vars.memo || undefined,
      }),
    onSuccess: (res: ScanResponse, vars) => {
      const whCode =
        warehouses.find((w) => w.id === vars.whId)?.code ?? "WH";

      if (res.low_stock_alert_triggered) {
        playScanSound("warning", muted);
        toast.warning(
          `Low-Stock Alert Queued: ${res.product.sku} dropped to ${res.new_quantity} (threshold ${res.product.reorder_threshold})`
        );
      } else {
        playScanSound("success", muted);
        toast.success(
          `${res.product.sku}: ${res.previous_quantity} -> ${res.new_quantity} units (${whCode})`
        );
      }

      setSessionLog((prev) => [
        {
          id: res.movement.id,
          time: new Date().toLocaleTimeString("en-US", {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
          sku: res.product.sku,
          name: res.product.name,
          warehouseCode: whCode,
          action: vars.act,
          delta: res.movement.delta,
          prevQty: res.previous_quantity,
          newQty: res.new_quantity,
          alertTriggered: res.low_stock_alert_triggered,
        },
        ...prev,
      ]);

      setBarcode("");
      setNote("");
      inputRef.current?.focus();

      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-analytics"] });
      void queryClient.invalidateQueries({ queryKey: ["movements"] });
    },
    onError: (err) => {
      playScanSound("error", muted);
      toast.error(err instanceof Error ? err.message : "Scan failed");
      inputRef.current?.focus();
    },
  });

  const executeScan = (codeOverride?: string) => {
    const code = (codeOverride ?? barcode).trim();
    if (!code) {
      toast.error("Scan or enter a barcode / SKU first.");
      inputRef.current?.focus();
      return;
    }
    if (!warehouseId) {
      toast.error("Select a warehouse first.");
      return;
    }
    if (action !== "ADJUSTMENT" && quantity <= 0) {
      toast.error("Quantity must be at least 1.");
      return;
    }

    scanMutation.mutate({
      code,
      whId: warehouseId,
      act: action,
      qty: quantity,
      memo: note,
    });
  };

  const handleCameraDetected = (detectedCode: string) => {
    setBarcode(detectedCode);
    if (autoSubmitCamera && warehouseId) {
      executeScan(detectedCode);
    } else {
      playScanSound("success", muted);
      toast.info(`Barcode captured: ${detectedCode}`);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeScan();
  };

  const actionOptions: Array<{
    id: ScanAction;
    label: string;
    desc: string;
    icon: typeof ArrowDownLeft;
    activeClass: string;
  }> = [
    {
      id: "IN",
      label: "Stock IN",
      desc: "Receive dock intake",
      icon: ArrowDownLeft,
      activeClass: "border-emerald-500 bg-emerald-500/12 text-emerald-500",
    },
    {
      id: "OUT",
      label: "Stock OUT",
      desc: "Dispatch shipment",
      icon: ArrowUpRight,
      activeClass: "border-amber-500 bg-amber-500/12 text-amber-500",
    },
    {
      id: "ADJUSTMENT",
      label: "Audit Set",
      desc: "Exact cycle count",
      icon: SlidersHorizontal,
      activeClass: "border-sky-500 bg-sky-500/12 text-sky-400",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Live Barcode Scan Station
          </h1>
          <p className="text-sm text-muted-foreground">
            Scan via camera or USB keyboard-wedge reader to commit atomic stock
            updates.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-500" />
            )}
            {muted ? "Sound Muted" : "Beep On"}
          </button>

          <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSubmitCamera}
              onChange={(e) => setAutoSubmitCamera(e.target.checked)}
              className="accent-emerald-500 h-3.5 w-3.5 rounded"
            />
            Auto-commit camera
          </label>
        </div>
      </div>

      {/* Main Split Station */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Camera + USB Input + Quick Test Barcodes */}
        <div className="lg:col-span-6 space-y-5">
          <CameraScanner onDetected={handleCameraDetected} />

          {/* USB Keyboard-Wedge / Manual Entry */}
          <form
            onSubmit={handleFormSubmit}
            className="rounded-xl border border-border bg-card p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-semibold text-foreground">
                  USB Handheld / Manual Barcode Input
                </h2>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                PRESS ENTER TO COMMIT
              </span>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  ref={inputRef}
                  autoFocus
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Scan barcode (e.g. 8901234560011) or type SKU..."
                  className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={scanMutation.isPending || !barcode.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              >
                {scanMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ScanBarcode className="h-4 w-4" />
                )}
                Commit
              </button>
            </div>

            {/* Quick-Fill Tenant Barcodes for Easy Testing */}
            {products.length > 0 && (
              <div className="pt-2 border-t border-border space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Quick-Load Tenant Barcodes (Click to Stage)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {products.slice(0, 6).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setBarcode(p.barcode);
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        "rounded-md border px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer",
                        barcode === p.barcode
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                          : "border-border bg-background text-muted-foreground hover:border-emerald-500/40 hover:text-foreground"
                      )}
                      title={`${p.name} (${p.barcode})`}
                    >
                      {p.sku}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Right Column: Controls, Matched Preview & Session Log */}
        <div className="lg:col-span-6 space-y-5">
          {/* Operation Controls Card */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-5">
            {/* Warehouse Selector */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <WarehouseIcon className="h-3.5 w-3.5" />
                Target Warehouse
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                disabled={whLoading}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    [{w.code}] {w.name} ({w.location})
                  </option>
                ))}
              </select>
            </div>

            {/* Action Switcher */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Scan Action Mode
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {actionOptions.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = action === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAction(opt.id)}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-all cursor-pointer",
                        isSelected
                          ? opt.activeClass
                          : "border-border bg-background text-muted-foreground hover:text-foreground hover:border-border/80"
                      )}
                    >
                      <Icon className="h-4 w-4 mb-1.5" />
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="text-[10px] opacity-80 mt-0.5">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper + Optional Note */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {action === "ADJUSTMENT" ? "Exact Target Qty" : "Scan Quantity"}
                </label>
                <div className="flex items-center rounded-lg border border-border bg-background overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) =>
                        Math.max(action === "ADJUSTMENT" ? 0 : 1, q - 1)
                      )
                    }
                    className="px-3 py-2.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={action === "ADJUSTMENT" ? 0 : 1}
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(
                        Math.max(
                          action === "ADJUSTMENT" ? 0 : 1,
                          Number(e.target.value) || 0
                        )
                      )
                    }
                    className="w-full bg-transparent text-center font-mono text-sm font-semibold text-foreground focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="px-3 py-2.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Reference / Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="PO #4821, Dock B..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Live Matched Product Preview */}
            <div className="rounded-xl border border-border bg-background/80 p-4">
              {!barcode.trim() ? (
                <p className="text-xs text-muted-foreground text-center py-3">
                  Stage or scan a barcode to preview current warehouse stock and
                  threshold impact before committing.
                </p>
              ) : !matchedProduct ? (
                <div className="flex items-center gap-2.5 text-xs text-rose-500">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>
                    No SKU matched{" "}
                    <span className="font-mono font-semibold">{barcode}</span>{" "}
                    in this tenant.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-500">
                          {matchedProduct.sku}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {matchedProduct.barcode}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-foreground truncate">
                        {matchedProduct.name}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground shrink-0">
                      {formatCurrency(matchedProduct.unit_cost)}/u
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-card p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground">
                        In {activeWarehouse?.code ?? "WH"}
                      </p>
                      <p className="font-mono text-sm font-semibold text-foreground">
                        {currentWarehouseQty}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground">
                        After Scan
                      </p>
                      <p
                        className={cn(
                          "font-mono text-sm font-semibold",
                          wouldConflict
                            ? "text-rose-500"
                            : wouldBreachThreshold
                              ? "text-amber-500"
                              : "text-emerald-500"
                        )}
                      >
                        {projectedQty}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground">
                        Threshold
                      </p>
                      <p className="font-mono text-sm font-semibold text-muted-foreground">
                        {matchedProduct.reorder_threshold}
                      </p>
                    </div>
                  </div>

                  {wouldConflict && (
                    <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        Will reject with <strong>409 Conflict</strong>: cannot
                        dispatch {quantity} when only {currentWarehouseQty}{" "}
                        available.
                      </span>
                    </div>
                  )}

                  {wouldBreachThreshold && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
                      <MailWarning className="h-4 w-4 shrink-0" />
                      <span>
                        Stock will hit or drop below reorder threshold (
                        {matchedProduct.reorder_threshold}). Low-stock Celery
                        alert will trigger if not already notified.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Live Session Scan Log */}
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Session Scan Log
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                {sessionLog.length} scan{sessionLog.length === 1 ? "" : "s"}
              </span>
            </div>

            {sessionLog.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Scans committed during this shift will stream here in real time.
              </p>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-border">
                {sessionLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry.alertTriggered ? (
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">
                          <span className="font-mono text-muted-foreground mr-1.5">
                            {entry.sku}
                          </span>
                          {entry.name}
                        </p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {entry.time} | {entry.warehouseCode} | {entry.prevQty}{" "}
                          -&gt; {entry.newQty}
                          {entry.alertTriggered ? " | ALERT QUEUED" : ""}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "font-mono font-semibold shrink-0",
                        entry.delta >= 0
                          ? "text-emerald-500"
                          : "text-amber-500"
                      )}
                    >
                      {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
