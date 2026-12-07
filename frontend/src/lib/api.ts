import type {
  AuthSession,
  CreateProductRequest,
  CreateWarehouseRequest,
  DashboardAnalytics,
  GenerateReportRequest,
  LoginRequest,
  Product,
  RegisterTenantRequest,
  ReportJob,
  ScanRequest,
  ScanResponse,
  StockMovement,
  Tenant,
  TransferRequest,
  UpdateAlertSettingsRequest,
  UpdateProductRequest,
  Warehouse,
} from "@/types/api";
import { mockApi } from "./mockApi";

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  "http://localhost:8000/api";

const SESSION_KEY = "stockforge_auth_session";

export function getStoredSession(): AuthSession | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function clearStoredSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = getStoredSession();
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (session?.access_token) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    if (res.status === 401) {
      clearStoredSession();
    }
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string; message?: string };
      detail = body.detail || body.message || detail;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

export const api = {
  isMock: USE_MOCK,

  auth: {
    login: (payload: LoginRequest) =>
      USE_MOCK
        ? mockApi.login(payload)
        : request<AuthSession>("/auth/login", {
            method: "POST",
            body: JSON.stringify(payload),
          }).then((session) => {
            localStorage.setItem(SESSION_KEY, JSON.stringify(session));
            return session;
          }),

    registerTenant: (payload: RegisterTenantRequest) =>
      USE_MOCK
        ? mockApi.registerTenant(payload)
        : request<AuthSession>("/auth/register-tenant", {
            method: "POST",
            body: JSON.stringify(payload),
          }).then((session) => {
            localStorage.setItem(SESSION_KEY, JSON.stringify(session));
            return session;
          }),

    me: () =>
      USE_MOCK ? mockApi.getMe() : request<AuthSession>("/auth/me"),
  },

  warehouses: {
    list: () =>
      USE_MOCK ? mockApi.getWarehouses() : request<Warehouse[]>("/warehouses"),
    create: (payload: CreateWarehouseRequest) =>
      USE_MOCK
        ? mockApi.createWarehouse(payload)
        : request<Warehouse>("/warehouses", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
  },

  products: {
    list: () =>
      USE_MOCK ? mockApi.getProducts() : request<Product[]>("/products"),
    byBarcode: (barcode: string) =>
      USE_MOCK
        ? mockApi.getProductByBarcode(barcode)
        : request<Product | null>(
            `/products/barcode/${encodeURIComponent(barcode)}`
          ),
    create: (payload: CreateProductRequest) =>
      USE_MOCK
        ? mockApi.createProduct(payload)
        : request<Product>("/products", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    update: (productId: string, payload: UpdateProductRequest) =>
      USE_MOCK
        ? mockApi.updateProduct(productId, payload)
        : request<Product>(`/products/${productId}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          }),
  },

  inventory: {
    scan: (payload: ScanRequest) =>
      USE_MOCK
        ? mockApi.scanInventory(payload)
        : request<ScanResponse>("/inventory/scan", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    transfer: (payload: TransferRequest) =>
      USE_MOCK
        ? mockApi.transferStock(payload)
        : request<{ ok: boolean }>("/inventory/transfer", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    movements: () =>
      USE_MOCK
        ? mockApi.getMovements()
        : request<StockMovement[]>("/inventory/movements"),
  },

  reports: {
    list: () =>
      USE_MOCK ? mockApi.getReports() : request<ReportJob[]>("/reports"),
    generate: (payload: GenerateReportRequest) =>
      USE_MOCK
        ? mockApi.generateReport(payload)
        : request<ReportJob>("/reports/generate", {
            method: "POST",
            body: JSON.stringify(payload),
          }),
    updateAlertSettings: (payload: UpdateAlertSettingsRequest) =>
      USE_MOCK
        ? mockApi.updateAlertSettings(payload)
        : request<Tenant>("/tenants/alert-settings", {
            method: "PATCH",
            body: JSON.stringify(payload),
          }),
    triggerStockSweep: () =>
      USE_MOCK
        ? mockApi.triggerStockSweep()
        : request<{ low_stock_found: number; alert_email: string }>(
            "/alerts/sweep",
            { method: "POST" }
          ),
  },

  analytics: {
    dashboard: () =>
      USE_MOCK
        ? mockApi.getDashboardAnalytics()
        : request<DashboardAnalytics>("/analytics/dashboard"),
  },

  resetDemo: () => {
    if (USE_MOCK) mockApi.resetDemoData();
  },
};
