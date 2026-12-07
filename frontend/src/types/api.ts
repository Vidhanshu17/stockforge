export type UserRole = "admin" | "manager" | "staff";
export type PlanTier = "starter" | "pro" | "enterprise";
export type MovementType = "IN" | "OUT" | "TRANSFER" | "ADJUSTMENT";
export type ReportType =
  | "stock_valuation"
  | "low_stock_reorder"
  | "monthly_movements";
export type ReportStatus = "pending" | "processing" | "completed" | "failed";

// --- Auth & Tenant ---

export interface Tenant {
  id: string;
  name: string;
  plan_tier: PlanTier;
  alert_email: string;
  daily_digest_enabled: boolean;
  created_at: string;
}

export interface User {
  id: string;
  tenant_id: string;
  full_name: string;
  email: string;
  role: UserRole;
}

export interface AuthSession {
  access_token: string;
  user: User;
  tenant: Tenant;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterTenantRequest {
  company_name: string;
  full_name: string;
  email: string;
  password: string;
  alert_email: string;
}

// --- Warehouses ---

export interface Warehouse {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  location: string;
  total_skus: number;
  total_units: number;
  low_stock_count: number;
  total_valuation: number;
}

export interface CreateWarehouseRequest {
  name: string;
  code: string;
  location: string;
}

// --- Products & Inventory ---

export interface InventoryLevelSummary {
  warehouse_id: string;
  warehouse_name: string;
  quantity: number;
  low_stock_notified_at: string | null;
}

export interface Product {
  id: string;
  tenant_id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit_cost: number;
  reorder_threshold: number;
  total_quantity: number;
  is_low_stock: boolean;
  levels: InventoryLevelSummary[];
}

export interface CreateProductRequest {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit_cost: number;
  reorder_threshold: number;
  initial_warehouse_id?: string;
  initial_quantity?: number;
}

export interface UpdateProductRequest {
  name?: string;
  category?: string;
  unit_cost?: number;
  reorder_threshold?: number;
}

// --- Barcode Scan, Transfers & Audit Ledger ---

export interface ScanRequest {
  barcode: string;
  warehouse_id: string;
  action: "IN" | "OUT" | "ADJUSTMENT";
  quantity: number;
  note?: string;
}

export interface StockMovement {
  id: string;
  tenant_id: string;
  warehouse_id: string;
  warehouse_name: string;
  product_id: string;
  product_sku: string;
  product_name: string;
  delta: number;
  movement_type: MovementType;
  actor_email: string;
  note: string | null;
  created_at: string;
}

export interface ScanResponse {
  product: Product;
  warehouse_id: string;
  previous_quantity: number;
  new_quantity: number;
  movement: StockMovement;
  low_stock_alert_triggered: boolean;
}

export interface TransferRequest {
  product_id: string;
  from_warehouse_id: string;
  to_warehouse_id: string;
  quantity: number;
  note?: string;
}

// --- Async PDF Reports & Alert Settings ---

export interface ReportJob {
  id: string;
  tenant_id: string;
  report_type: ReportType;
  warehouse_id: string | null;
  warehouse_name: string | null;
  status: ReportStatus;
  file_url: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface GenerateReportRequest {
  report_type: ReportType;
  warehouse_id?: string | null;
}

export interface UpdateAlertSettingsRequest {
  alert_email: string;
  daily_digest_enabled: boolean;
}

// --- Executive Dashboard Analytics ---

export interface VelocityPoint {
  date: string;
  stock_in: number;
  stock_out: number;
}

export interface WarehouseDistributionPoint {
  warehouse_id: string;
  name: string;
  valuation: number;
  units: number;
  low_stock: number;
}

export interface LowStockWatchItem {
  product_id: string;
  sku: string;
  barcode: string;
  name: string;
  warehouse_id: string;
  warehouse_name: string;
  quantity: number;
  reorder_threshold: number;
  alert_sent: boolean;
}

export interface DashboardAnalytics {
  kpis: {
    total_valuation: number;
    active_skus: number;
    low_stock_count: number;
    scans_24h: number;
  };
  velocity_14d: VelocityPoint[];
  warehouse_distribution: WarehouseDistributionPoint[];
  low_stock_items: LowStockWatchItem[];
  recent_movements: StockMovement[];
}
