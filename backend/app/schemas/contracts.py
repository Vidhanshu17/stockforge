from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field

UserRole = Literal["admin", "manager", "staff"]
PlanTier = Literal["starter", "pro", "enterprise"]
MovementType = Literal["IN", "OUT", "TRANSFER", "ADJUSTMENT"]
ScanAction = Literal["IN", "OUT", "ADJUSTMENT"]
ReportType = Literal["stock_valuation", "low_stock_reorder", "monthly_movements"]
ReportStatus = Literal["pending", "processing", "completed", "failed"]


# --- Auth & Tenant ---


class TenantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    plan_tier: PlanTier
    alert_email: str
    daily_digest_enabled: bool
    created_at: datetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tenant_id: str
    full_name: str
    email: str
    role: UserRole


class AuthSessionOut(BaseModel):
    access_token: str
    user: UserOut
    tenant: TenantOut


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)


class RegisterTenantRequest(BaseModel):
    company_name: str = Field(min_length=2, max_length=160)
    full_name: str = Field(min_length=2, max_length=140)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    alert_email: EmailStr


class UpdateAlertSettingsRequest(BaseModel):
    alert_email: EmailStr
    daily_digest_enabled: bool


# --- Warehouses ---


class WarehouseOut(BaseModel):
    id: str
    tenant_id: str
    name: str
    code: str
    location: str
    total_skus: int
    total_units: int
    low_stock_count: int
    total_valuation: float


class CreateWarehouseRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    code: str = Field(min_length=2, max_length=24)
    location: str = Field(min_length=2, max_length=160)


# --- Products & Inventory ---


class InventoryLevelSummaryOut(BaseModel):
    warehouse_id: str
    warehouse_name: str
    quantity: int
    low_stock_notified_at: datetime | None


class ProductOut(BaseModel):
    id: str
    tenant_id: str
    sku: str
    barcode: str
    name: str
    category: str
    unit_cost: float
    reorder_threshold: int
    total_quantity: int
    is_low_stock: bool
    levels: list[InventoryLevelSummaryOut]


class CreateProductRequest(BaseModel):
    sku: str = Field(min_length=2, max_length=64)
    barcode: str = Field(min_length=4, max_length=80)
    name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=80)
    unit_cost: float = Field(ge=0)
    reorder_threshold: int = Field(ge=0)
    initial_warehouse_id: str | None = None
    initial_quantity: int = Field(default=0, ge=0)


class UpdateProductRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    category: str | None = Field(default=None, min_length=2, max_length=80)
    unit_cost: float | None = Field(default=None, ge=0)
    reorder_threshold: int | None = Field(default=None, ge=0)


# --- Barcode Scans, Transfers & Audit Ledger ---


class ScanRequest(BaseModel):
    barcode: str = Field(min_length=1, max_length=80)
    warehouse_id: str
    action: ScanAction
    quantity: int = Field(ge=0)
    note: str | None = Field(default=None, max_length=500)


class StockMovementOut(BaseModel):
    id: str
    tenant_id: str
    warehouse_id: str
    warehouse_name: str
    product_id: str
    product_sku: str
    product_name: str
    delta: int
    movement_type: MovementType
    actor_email: str
    note: str | None
    created_at: datetime


class ScanResponseOut(BaseModel):
    product: ProductOut
    warehouse_id: str
    previous_quantity: int
    new_quantity: int
    movement: StockMovementOut
    low_stock_alert_triggered: bool


class TransferRequest(BaseModel):
    product_id: str
    from_warehouse_id: str
    to_warehouse_id: str
    quantity: int = Field(gt=0)
    note: str | None = Field(default=None, max_length=500)


class TransferResponseOut(BaseModel):
    ok: bool = True


# --- Async PDF Reports & Alerts ---


class ReportJobOut(BaseModel):
    id: str
    tenant_id: str
    report_type: ReportType
    warehouse_id: str | None
    warehouse_name: str | None
    status: ReportStatus
    file_url: str | None
    error_message: str | None
    created_at: datetime
    completed_at: datetime | None


class GenerateReportRequest(BaseModel):
    report_type: ReportType
    warehouse_id: str | None = None


class StockSweepResponseOut(BaseModel):
    low_stock_found: int
    alert_email: str


# --- Executive Dashboard Analytics ---


class VelocityPointOut(BaseModel):
    date: str
    stock_in: int
    stock_out: int


class WarehouseDistributionPointOut(BaseModel):
    warehouse_id: str
    name: str
    valuation: int
    units: int
    low_stock: int


class LowStockWatchItemOut(BaseModel):
    product_id: str
    sku: str
    barcode: str
    name: str
    warehouse_id: str
    warehouse_name: str
    quantity: int
    reorder_threshold: int
    alert_sent: bool


class DashboardKPIsOut(BaseModel):
    total_valuation: float
    active_skus: int
    low_stock_count: int
    scans_24h: int


class DashboardAnalyticsOut(BaseModel):
    kpis: DashboardKPIsOut
    velocity_14d: list[VelocityPointOut]
    warehouse_distribution: list[WarehouseDistributionPointOut]
    low_stock_items: list[LowStockWatchItemOut]
    recent_movements: list[StockMovementOut]
