import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, AlertCircle, ScanLine } from "lucide-react";

interface CameraScannerProps {
  onDetected: (barcode: string) => void;
}

export function CameraScanner({ onDetected }: CameraScannerProps) {
  const rawId = useId();
  const containerId = `sf-cam-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastReadRef = useRef<{ code: string; time: number }>({
    code: "",
    time: 0,
  });
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    if (!instance) {
      setActive(false);
      return;
    }
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors if stream already ended
    } finally {
      scannerRef.current = null;
      setActive(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    setStarting(true);
    try {
      const instance = new Html5Qrcode(containerId);
      scannerRef.current = instance;

      await instance.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 240, height: 140 },
          aspectRatio: 1.6,
        },
        (decodedText) => {
          const now = Date.now();
          const last = lastReadRef.current;
          // 2-second cooldown for identical consecutive reads
          if (decodedText === last.code && now - last.time < 2000) {
            return;
          }
          lastReadRef.current = { code: decodedText, time: now };
          onDetectedRef.current(decodedText.trim());
        },
        () => {
          // Per-frame scan misses are normal; ignore silently
        }
      );

      setActive(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Camera permission denied or no camera detected.";
      setError(msg);
      await stopCamera();
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <ScanLine className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-semibold text-foreground">
            Camera Viewfinder
          </h2>
          {active && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              ACTIVE
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => (active ? void stopCamera() : void startCamera())}
          disabled={starting}
          className={
            active
              ? "inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
              : "inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors cursor-pointer"
          }
        >
          {active ? (
            <>
              <CameraOff className="h-3.5 w-3.5" />
              Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-3.5 w-3.5" />
              {starting ? "Starting..." : "Start Camera"}
            </>
          )}
        </button>
      </div>

      <div className="relative bg-slate-950 min-h-[230px] flex items-center justify-center">
        <div id={containerId} className="w-full" />

        {!active && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 mb-3">
              <Camera className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              Webcam &amp; Mobile Barcode Scanner Ready
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Supports EAN-13, UPC, Code 128, and QR labels. Or use the USB
              keyboard-wedge input below without a camera.
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 border-t border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
