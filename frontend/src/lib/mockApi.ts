import type {
  AuthSession,
  CreateProductRequest,
  CreateWarehouseRequest,
  DashboardAnalytics,
  GenerateReportRequest,
  LoginRequest,
  LowStockWatchItem,
  MovementType,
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
  User,
  VelocityPoint,
  Warehouse,
  WarehouseDistributionPoint,
} from "@/types/api";
import { createMockPdfUrl } from "./pdfMock";

const DB_KEY = "stockforge_mock_db_v1";
const SESSION_KEY = "stockforge_auth_session";

interface StoredUser extends User {
  password: string;
}

interface StoredWarehouse {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  location: string;
}

interface StoredProduct {
  id: string;
  tenant_id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit_cost: number;
  reorder_threshold: number;
}

interface StoredInventoryLevel {
  tenant_id: string;
  warehouse_id: string;
  product_id: string;
  quantity: number;
  low_stock_notified_at: string | null;
}

interface StoredReportJob extends ReportJob {
  queued_at_ms?: number;
}

interface MockDatabase {
  tenants: Tenant[];
  users: StoredUser[];
  warehouses: StoredWarehouse[];
  products: StoredProduct[];
  levels: StoredInventoryLevel[];
  movements: StockMovement[];
  reports: StoredReportJob[];
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function daysAgoIso(daysAgo: number, hoursOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(d.getHours() - hoursOffset);
  return d.toISOString();
}

function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createInitialDb(): MockDatabase {
  const t1 = "ten_apex";
  const t2 = "ten_nova";

  const tenants: Tenant[] = [
    {
      id: t1,
      name: "Apex Logistics Inc.",
      plan_tier: "pro",
      alert_email: "alerts@apexlogistics.io",
      daily_digest_enabled: true,
      created_at: daysAgoIso(90),
    },
    {
      id: t2,
      name: "Nova Retail Group",
      plan_tier: "enterprise",
      alert_email: "supplychain@novaretail.io",
      daily_digest_enabled: true,
      created_at: daysAgoIso(45),
    },
  ];

  const users: StoredUser[] = [
    {
      id: "usr_apex_admin",
      tenant_id: t1,
      full_name: "Aarav Mehta",
      email: "admin@apexlogistics.io",
      password: "password123",
      role: "admin",
    },
    {
      id: "usr_nova_admin",
      tenant_id: t2,
      full_name: "Priya Kapoor",
      email: "admin@novaretail.io",
      password: "password123",
      role: "admin",
    },
  ];

  const warehouses: StoredWarehouse[] = [
    {
      id: "wh_apex_del",
      tenant_id: t1,
      name: "North Hub - Delhi NCR",
      code: "DEL-01",
      location: "Ghaziabad, UP",
    },
    {
      id: "wh_apex_bom",
      tenant_id: t1,
      name: "West Port - Mumbai",
      code: "BOM-02",
      location: "Navi Mumbai, MH",
    },
    {
      id: "wh_apex_blr",
      tenant_id: t1,
      name: "South Tech Park - Bengaluru",
      code: "BLR-03",
      location: "Whitefield, KA",
    },
    {
      id: "wh_nova_hyd",
      tenant_id: t2,
      name: "Nova Central Fulfillment",
      code: "HYD-01",
      location: "Hyderabad, TS",
    },
    {
      id: "wh_nova_pun",
      tenant_id: t2,
      name: "Nova West Distribution",
      code: "PNQ-02",
      location: "Pune, MH",
    },
  ];

  const products: StoredProduct[] = [
    // Apex Logistics products
    {
      id: "prd_a1",
      tenant_id: t1,
      sku: "APX-SCN-100",
      barcode: "8901234560011",
      name: "Zebra Wireless 2D Barcode Scanner",
      category: "Hardware",
      unit_cost: 185.0,
      reorder_threshold: 15,
    },
    {
      id: "prd_a2",
      tenant_id: t1,
      sku: "APX-LBL-406",
      barcode: "8901234560028",
      name: "Thermal Shipping Labels (4x6, 1000 Roll)",
      category: "Consumables",
      unit_cost: 24.5,
      reorder_threshold: 40,
    },
    {
      id: "prd_a3",
      tenant_id: t1,
      sku: "APX-PLT-220",
      barcode: "8901234560035",
      name: "Heavy-Duty HDPE Euro Pallet",
      category: "Storage",
      unit_cost: 52.0,
      reorder_threshold: 25,
    },
    {
      id: "prd_a4",
      tenant_id: t1,
      sku: "APX-WRP-880",
      barcode: "8901234560042",
      name: "Industrial Stretch Wrap Film (80 Gauge)",
      category: "Packaging",
      unit_cost: 19.75,
      reorder_threshold: 30,
    },
    {
      id: "prd_a5",
      tenant_id: t1,
      sku: "APX-RFD-512",
      barcode: "8901234560059",
      name: "UHF RFID Pallet Tags (Pack of 50)",
      category: "Tracking",
      unit_cost: 68.0,
      reorder_threshold: 20,
    },
    {
      id: "prd_a6",
      tenant_id: t1,
      sku: "APX-BAT-900",
      barcode: "8901234560066",
      name: "Lithium Forklift Sensor Battery Pack",
      category: "Power",
      unit_cost: 142.0,
      reorder_threshold: 10,
    },
    {
      id: "prd_a7",
      tenant_id: t1,
      sku: "APX-CRN-310",
      barcode: "8901234560073",
      name: "Corrugated Heavy Export Carton (L)",
      category: "Packaging",
      unit_cost: 4.2,
      reorder_threshold: 120,
    },
    {
      id: "prd_a8",
      tenant_id: t1,
      sku: "APX-GLV-045",
      barcode: "8901234560080",
      name: "Cut-Resistant Warehouse Gloves (Pair)",
      category: "Safety",
      unit_cost: 12.0,
      reorder_threshold: 35,
    },
    // Nova Retail products
    {
      id: "prd_n1",
      tenant_id: t2,
      sku: "NVA-EAR-201",
      barcode: "8909876540014",
      name: "NovaPulse ANC Wireless Earbuds",
      category: "Audio",
      unit_cost: 49.0,
      reorder_threshold: 30,
    },
    {
      id: "prd_n2",
      tenant_id: t2,
      sku: "NVA-KBD-750",
      barcode: "8909876540021",
      name: "Mechanical 75% Tactile Keyboard",
      category: "Peripherals",
      unit_cost: 74.0,
      reorder_threshold: 20,
    },
    {
      id: "prd_n3",
      tenant_id: t2,
      sku: "NVA-CHG-100",
      barcode: "8909876540038",
      name: "100W GaN Dual USB-C Fast Charger",
      category: "Accessories",
      unit_cost: 28.5,
      reorder_threshold: 45,
    },
    {
      id: "prd_n4",
      tenant_id: t2,
      sku: "NVA-HUB-410",
      barcode: "8909876540045",
      name: "Thunderbolt 4 8-Port Aluminum Dock",
      category: "Peripherals",
      unit_cost: 112.0,
      reorder_threshold: 12,
    },
  ];

  const levels: StoredInventoryLevel[] = [
    // Apex Logistics levels (mix of healthy and low-stock)
    { tenant_id: t1, warehouse_id: "wh_apex_del", product_id: "prd_a1", quantity: 26, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_bom", product_id: "prd_a1", quantity: 11, low_stock_notified_at: daysAgoIso(1) },
    { tenant_id: t1, warehouse_id: "wh_apex_del", product_id: "prd_a2", quantity: 18, low_stock_notified_at: daysAgoIso(0, 5) },
    { tenant_id: t1, warehouse_id: "wh_apex_blr", product_id: "prd_a2", quantity: 64, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_del", product_id: "prd_a3", quantity: 82, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_bom", product_id: "prd_a3", quantity: 44, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_del", product_id: "prd_a4", quantity: 22, low_stock_notified_at: daysAgoIso(0, 3) },
    { tenant_id: t1, warehouse_id: "wh_apex_blr", product_id: "prd_a4", quantity: 58, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_bom", product_id: "prd_a5", quantity: 37, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_blr", product_id: "prd_a5", quantity: 14, low_stock_notified_at: daysAgoIso(1, 2) },
    { tenant_id: t1, warehouse_id: "wh_apex_del", product_id: "prd_a6", quantity: 7, low_stock_notified_at: daysAgoIso(0, 8) },
    { tenant_id: t1, warehouse_id: "wh_apex_del", product_id: "prd_a7", quantity: 290, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_bom", product_id: "prd_a7", quantity: 165, low_stock_notified_at: null },
    { tenant_id: t1, warehouse_id: "wh_apex_blr", product_id: "prd_a8", quantity: 48, low_stock_notified_at: null },
    // Nova Retail levels
    { tenant_id: t2, warehouse_id: "wh_nova_hyd", product_id: "prd_n1", quantity: 95, low_stock_notified_at: null },
    { tenant_id: t2, warehouse_id: "wh_nova_pun", product_id: "prd_n1", quantity: 21, low_stock_notified_at: daysAgoIso(0, 6) },
    { tenant_id: t2, warehouse_id: "wh_nova_hyd", product_id: "prd_n2", quantity: 42, low_stock_notified_at: null },
    { tenant_id: t2, warehouse_id: "wh_nova_pun", product_id: "prd_n3", quantity: 16, low_stock_notified_at: daysAgoIso(1) },
    { tenant_id: t2, warehouse_id: "wh_nova_hyd", product_id: "prd_n4", quantity: 28, low_stock_notified_at: null },
  ];

  // Generate 14 days of realistic stock movements for Apex & Nova
  const movements: StockMovement[] = [];
  const apexSeedPattern = [
    { d: 13, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a7", sku: "APX-CRN-310", pname: "Corrugated Heavy Export Carton (L)", delta: 140, type: "IN" as MovementType },
    { d: 12, wh: "wh_apex_bom", whName: "West Port - Mumbai", pid: "prd_a3", sku: "APX-PLT-220", pname: "Heavy-Duty HDPE Euro Pallet", delta: -18, type: "OUT" as MovementType },
    { d: 11, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a2", sku: "APX-LBL-406", pname: "Thermal Shipping Labels (4x6, 1000 Roll)", delta: 60, type: "IN" as MovementType },
    { d: 10, wh: "wh_apex_blr", whName: "South Tech Park - Bengaluru", pid: "prd_a5", sku: "APX-RFD-512", pname: "UHF RFID Pallet Tags (Pack of 50)", delta: -14, type: "OUT" as MovementType },
    { d: 9, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a4", sku: "APX-WRP-880", pname: "Industrial Stretch Wrap Film (80 Gauge)", delta: 45, type: "IN" as MovementType },
    { d: 8, wh: "wh_apex_bom", whName: "West Port - Mumbai", pid: "prd_a7", sku: "APX-CRN-310", pname: "Corrugated Heavy Export Carton (L)", delta: -55, type: "OUT" as MovementType },
    { d: 7, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a1", sku: "APX-SCN-100", pname: "Zebra Wireless 2D Barcode Scanner", delta: 12, type: "IN" as MovementType },
    { d: 6, wh: "wh_apex_blr", whName: "South Tech Park - Bengaluru", pid: "prd_a8", sku: "APX-GLV-045", pname: "Cut-Resistant Warehouse Gloves (Pair)", delta: -20, type: "OUT" as MovementType },
    { d: 5, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a3", sku: "APX-PLT-220", pname: "Heavy-Duty HDPE Euro Pallet", delta: 35, type: "IN" as MovementType },
    { d: 4, wh: "wh_apex_bom", whName: "West Port - Mumbai", pid: "prd_a1", sku: "APX-SCN-100", pname: "Zebra Wireless 2D Barcode Scanner", delta: -6, type: "OUT" as MovementType },
    { d: 3, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a4", sku: "APX-WRP-880", pname: "Industrial Stretch Wrap Film (80 Gauge)", delta: -28, type: "OUT" as MovementType },
    { d: 2, wh: "wh_apex_blr", whName: "South Tech Park - Bengaluru", pid: "prd_a2", sku: "APX-LBL-406", pname: "Thermal Shipping Labels (4x6, 1000 Roll)", delta: 40, type: "IN" as MovementType },
    { d: 1, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a6", sku: "APX-BAT-900", pname: "Lithium Forklift Sensor Battery Pack", delta: -5, type: "OUT" as MovementType },
    { d: 0, wh: "wh_apex_del", whName: "North Hub - Delhi NCR", pid: "prd_a2", sku: "APX-LBL-406", pname: "Thermal Shipping Labels (4x6, 1000 Roll)", delta: -24, type: "OUT" as MovementType },
    { d: 0, wh: "wh_apex_bom", whName: "West Port - Mumbai", pid: "prd_a7", sku: "APX-CRN-310", pname: "Corrugated Heavy Export Carton (L)", delta: 50, type: "IN" as MovementType },
  ];

  apexSeedPattern.forEach((m, idx) => {
    movements.push({
      id: `mov_a_${idx + 1}`,
      tenant_id: t1,
      warehouse_id: m.wh,
      warehouse_name: m.whName,
      product_id: m.pid,
      product_sku: m.sku,
      product_name: m.pname,
      delta: m.delta,
      movement_type: m.type,
      actor_email: "admin@apexlogistics.io",
      note: m.type === "IN" ? "Supplier dock intake" : "Outbound order dispatch",
      created_at: daysAgoIso(m.d, idx % 6),
    });
  });

  const novaSeedPattern = [
    { d: 6, wh: "wh_nova_hyd", whName: "Nova Central Fulfillment", pid: "prd_n1", sku: "NVA-EAR-201", pname: "NovaPulse ANC Wireless Earbuds", delta: 80, type: "IN" as MovementType },
    { d: 4, wh: "wh_nova_pun", whName: "Nova West Distribution", pid: "prd_n3", sku: "NVA-CHG-100", pname: "100W GaN Dual USB-C Fast Charger", delta: -32, type: "OUT" as MovementType },
    { d: 2, wh: "wh_nova_hyd", whName: "Nova Central Fulfillment", pid: "prd_n2", sku: "NVA-KBD-750", pname: "Mechanical 75% Tactile Keyboard", delta: 25, type: "IN" as MovementType },
    { d: 0, wh: "wh_nova_pun", whName: "Nova West Distribution", pid: "prd_n1", sku: "NVA-EAR-201", pname: "NovaPulse ANC Wireless Earbuds", delta: -15, type: "OUT" as MovementType },
  ];

  novaSeedPattern.forEach((m, idx) => {
    movements.push({
      id: `mov_n_${idx + 1}`,
      tenant_id: t2,
      warehouse_id: m.wh,
      warehouse_name: m.whName,
      product_id: m.pid,
      product_sku: m.sku,
      product_name: m.pname,
      delta: m.delta,
      movement_type: m.type,
      actor_email: "admin@novaretail.io",
      note: m.type === "IN" ? "Batch replenishment" : "E-commerce fulfillment",
      created_at: daysAgoIso(m.d, idx % 4),
    });
  });

  const reports: StoredReportJob[] = [
    {
      id: "rep_apex_01",
      tenant_id: t1,
      report_type: "stock_valuation",
      warehouse_id: null,
      warehouse_name: "All Warehouses",
      status: "completed",
      file_url: null,
      error_message: null,
      created_at: daysAgoIso(1, 3),
      completed_at: daysAgoIso(1, 3),
    },
    {
      id: "rep_nova_01",
      tenant_id: t2,
      report_type: "low_stock_reorder",
      warehouse_id: null,
      warehouse_name: "All Warehouses",
      status: "completed",
      file_url: null,
      error_message: null,
      created_at: daysAgoIso(1, 1),
      completed_at: daysAgoIso(1, 1),
    },
  ];

  return { tenants, users, warehouses, products, levels, movements, reports };
}

function loadDb(): MockDatabase {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) {
    const seeded = createInitialDb();
    saveDb(seeded);
    return seeded;
  }
  try {
    return JSON.parse(raw) as MockDatabase;
  } catch {
    const seeded = createInitialDb();
    saveDb(seeded);
    return seeded;
  }
}

function saveDb(db: MockDatabase): void {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function getActiveSession(): AuthSession {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) throw new Error("Not authenticated. Please sign in.");
  return JSON.parse(raw) as AuthSession;
}

function hydrateProduct(db: MockDatabase, p: StoredProduct): Product {
  const whMap = new Map(
    db.warehouses
      .filter((w) => w.tenant_id === p.tenant_id)
      .map((w) => [w.id, w.name])
  );

  const productLevels = db.levels
    .filter((l) => l.tenant_id === p.tenant_id && l.product_id === p.id)
    .map((l) => ({
      warehouse_id: l.warehouse_id,
      warehouse_name: whMap.get(l.warehouse_id) ?? "Unknown Warehouse",
      quantity: l.quantity,
      low_stock_notified_at: l.low_stock_notified_at,
    }));

  const total_quantity = productLevels.reduce((sum, l) => sum + l.quantity, 0);
  const is_low_stock =
    productLevels.length === 0
      ? total_quantity <= p.reorder_threshold
      : productLevels.some((l) => l.quantity <= p.reorder_threshold);

  return {
    ...p,
    total_quantity,
    is_low_stock,
    levels: productLevels,
  };
}

function buildReportPdf(db: MockDatabase, job: StoredReportJob): string {
  const tenant = db.tenants.find((t) => t.id === job.tenant_id);
  const tenantName = tenant?.name ?? "StockForge Tenant";
  const products = db.products
    .filter((p) => p.tenant_id === job.tenant_id)
    .map((p) => hydrateProduct(db, p));

  const titleMap = {
    stock_valuation: "StockForge - Inventory Stock Valuation Report",
    low_stock_reorder: "StockForge - Low-Stock Reorder Sheet",
    monthly_movements: "StockForge - Stock Movement Audit Ledger",
  };

  const lines: string[] = [];

  if (job.report_type === "stock_valuation") {
    lines.push("SKU          | PRODUCT NAME                        | QTY  | UNIT ($) | VALUE ($)");
    lines.push("-------------+-------------------------------------+------+----------+----------");
    let grandTotal = 0;
    for (const p of products) {
      const value = p.total_quantity * p.unit_cost;
      grandTotal += value;
      lines.push(
        `${p.sku.padEnd(12)} | ${p.name.slice(0, 35).padEnd(35)} | ${String(p.total_quantity).padStart(4)} | ${p.unit_cost.toFixed(2).padStart(8)} | ${value.toFixed(2).padStart(9)}`
      );
    }
    lines.push("--------------------------------------------------------------------------------");
    lines.push(`TOTAL INVENTORY VALUATION: $${grandTotal.toFixed(2)}`);
  } else if (job.report_type === "low_stock_reorder") {
    lines.push("SKU          | WAREHOUSE                 | QTY  | THRESHOLD | SUGGESTED ORDER");
    lines.push("-------------+---------------------------+------+-----------+----------------");
    for (const p of products) {
      for (const lvl of p.levels) {
        if (lvl.quantity <= p.reorder_threshold) {
          const orderQty = Math.max(p.reorder_threshold * 2 - lvl.quantity, 10);
          lines.push(
            `${p.sku.padEnd(12)} | ${lvl.warehouse_name.slice(0, 25).padEnd(25)} | ${String(lvl.quantity).padStart(4)} | ${String(p.reorder_threshold).padStart(9)} | +${orderQty} units`
          );
        }
      }
    }
    if (lines.length === 2) {
      lines.push("All SKU levels are currently above configured reorder thresholds.");
    }
  } else {
    lines.push("DATE       | TYPE       | SKU          | DELTA | WAREHOUSE");
    lines.push("-----------+------------+--------------+-------+--------------------------");
    const moves = db.movements
      .filter((m) => m.tenant_id === job.tenant_id)
      .slice(0, 30);
    for (const m of moves) {
      const d = m.created_at.slice(0, 10);
      const deltaStr = m.delta >= 0 ? `+${m.delta}` : String(m.delta);
      lines.push(
        `${d} | ${m.movement_type.padEnd(10)} | ${m.product_sku.padEnd(12)} | ${deltaStr.padStart(5)} | ${m.warehouse_name.slice(0, 24)}`
      );
    }
  }

  return createMockPdfUrl(titleMap[job.report_type], tenantName, lines);
}

export const mockApi = {
  resetDemoData(): void {
    localStorage.removeItem(DB_KEY);
    loadDb();
  },

  async login(payload: LoginRequest): Promise<AuthSession> {
    await delay(220);
    const db = loadDb();
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === payload.email.trim().toLowerCase() &&
        u.password === payload.password
    );
    if (!user) {
      throw new Error("Invalid email or password. Try admin@apexlogistics.io / password123");
    }
    const tenant = db.tenants.find((t) => t.id === user.tenant_id);
    if (!tenant) throw new Error("Tenant organization not found.");

    const { password: _pw, ...safeUser } = user;
    void _pw;

    const session: AuthSession = {
      access_token: `mock_jwt_${tenant.id}_${user.id}`,
      user: safeUser,
      tenant,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  },

  async registerTenant(payload: RegisterTenantRequest): Promise<AuthSession> {
    await delay(260);
    const db = loadDb();
    const emailLower = payload.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailLower)) {
      throw new Error("An account with this email already exists.");
    }

    const tenantId = uid("ten");
    const tenant: Tenant = {
      id: tenantId,
      name: payload.company_name.trim(),
      plan_tier: "pro",
      alert_email: payload.alert_email.trim(),
      daily_digest_enabled: true,
      created_at: new Date().toISOString(),
    };

    const newUser: StoredUser = {
      id: uid("usr"),
      tenant_id: tenantId,
      full_name: payload.full_name.trim(),
      email: emailLower,
      password: payload.password,
      role: "admin",
    };

    // Provision a default primary warehouse for the newly onboarded tenant
    db.tenants.push(tenant);
    db.users.push(newUser);
    db.warehouses.push({
      id: uid("wh"),
      tenant_id: tenantId,
      name: "Main Fulfillment Center",
      code: "HQ-01",
      location: "Primary Operations Site",
    });
    saveDb(db);

    const { password: _pw, ...safeUser } = newUser;
    void _pw;

    const session: AuthSession = {
      access_token: `mock_jwt_${tenant.id}_${newUser.id}`,
      user: safeUser,
      tenant,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  },

  async getMe(): Promise<AuthSession> {
    await delay(80);
    const session = getActiveSession();
    const db = loadDb();
    const tenant = db.tenants.find((t) => t.id === session.tenant.id);
    if (tenant) {
      const updated = { ...session, tenant };
      localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
      return updated;
    }
    return session;
  },

  async getWarehouses(): Promise<Warehouse[]> {
    await delay(140);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const prodMap = new Map(
      db.products
        .filter((p) => p.tenant_id === tenant.id)
        .map((p) => [p.id, p])
    );

    return db.warehouses
      .filter((w) => w.tenant_id === tenant.id)
      .map((w) => {
        const wLevels = db.levels.filter(
          (l) => l.tenant_id === tenant.id && l.warehouse_id === w.id
        );
        let totalUnits = 0;
        let lowStockCount = 0;
        let totalValuation = 0;
        for (const lvl of wLevels) {
          const prod = prodMap.get(lvl.product_id);
          if (!prod) continue;
          totalUnits += lvl.quantity;
          totalValuation += lvl.quantity * prod.unit_cost;
          if (lvl.quantity <= prod.reorder_threshold) lowStockCount += 1;
        }
        return {
          ...w,
          total_skus: wLevels.length,
          total_units: totalUnits,
          low_stock_count: lowStockCount,
          total_valuation: Number(totalValuation.toFixed(2)),
        };
      });
  },

  async createWarehouse(payload: CreateWarehouseRequest): Promise<Warehouse> {
    await delay(180);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const wh: StoredWarehouse = {
      id: uid("wh"),
      tenant_id: tenant.id,
      name: payload.name.trim(),
      code: payload.code.trim().toUpperCase(),
      location: payload.location.trim(),
    };
    db.warehouses.push(wh);
    saveDb(db);
    return {
      ...wh,
      total_skus: 0,
      total_units: 0,
      low_stock_count: 0,
      total_valuation: 0,
    };
  },

  async getProducts(): Promise<Product[]> {
    await delay(150);
    const { tenant } = getActiveSession();
    const db = loadDb();
    return db.products
      .filter((p) => p.tenant_id === tenant.id)
      .map((p) => hydrateProduct(db, p));
  },

  async getProductByBarcode(barcode: string): Promise<Product | null> {
    await delay(90);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const found = db.products.find(
      (p) =>
        p.tenant_id === tenant.id &&
        (p.barcode.toLowerCase() === barcode.trim().toLowerCase() ||
          p.sku.toLowerCase() === barcode.trim().toLowerCase())
    );
    return found ? hydrateProduct(db, found) : null;
  },

  async createProduct(payload: CreateProductRequest): Promise<Product> {
    await delay(200);
    const { tenant, user } = getActiveSession();
    const db = loadDb();

    const skuUpper = payload.sku.trim().toUpperCase();
    const barcodeTrim = payload.barcode.trim();

    if (
      db.products.some(
        (p) =>
          p.tenant_id === tenant.id &&
          (p.sku.toUpperCase() === skuUpper || p.barcode === barcodeTrim)
      )
    ) {
      throw new Error("A product with this SKU or barcode already exists in your tenant.");
    }

    const prod: StoredProduct = {
      id: uid("prd"),
      tenant_id: tenant.id,
      sku: skuUpper,
      barcode: barcodeTrim,
      name: payload.name.trim(),
      category: payload.category.trim(),
      unit_cost: Number(payload.unit_cost),
      reorder_threshold: Number(payload.reorder_threshold),
    };
    db.products.push(prod);

    const whId =
      payload.initial_warehouse_id ||
      db.warehouses.find((w) => w.tenant_id === tenant.id)?.id;
    const initQty = Math.max(0, Number(payload.initial_quantity ?? 0));

    if (whId) {
      const wh = db.warehouses.find((w) => w.id === whId);
      db.levels.push({
        tenant_id: tenant.id,
        warehouse_id: whId,
        product_id: prod.id,
        quantity: initQty,
        low_stock_notified_at:
          initQty <= prod.reorder_threshold ? new Date().toISOString() : null,
      });

      if (initQty > 0) {
        db.movements.unshift({
          id: uid("mov"),
          tenant_id: tenant.id,
          warehouse_id: whId,
          warehouse_name: wh?.name ?? "Warehouse",
          product_id: prod.id,
          product_sku: prod.sku,
          product_name: prod.name,
          delta: initQty,
          movement_type: "IN",
          actor_email: user.email,
          note: "Initial product stock onboarding",
          created_at: new Date().toISOString(),
        });
      }
    }

    saveDb(db);
    return hydrateProduct(db, prod);
  },

  async updateProduct(
    productId: string,
    payload: UpdateProductRequest
  ): Promise<Product> {
    await delay(160);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const prod = db.products.find(
      (p) => p.id === productId && p.tenant_id === tenant.id
    );
    if (!prod) throw new Error("Product not found in active tenant.");

    if (payload.name !== undefined) prod.name = payload.name.trim();
    if (payload.category !== undefined) prod.category = payload.category.trim();
    if (payload.unit_cost !== undefined) prod.unit_cost = Number(payload.unit_cost);
    if (payload.reorder_threshold !== undefined) {
      prod.reorder_threshold = Number(payload.reorder_threshold);
    }

    saveDb(db);
    return hydrateProduct(db, prod);
  },

  async scanInventory(payload: ScanRequest): Promise<ScanResponse> {
    await delay(160);
    const { tenant, user } = getActiveSession();
    const db = loadDb();

    const prod = db.products.find(
      (p) =>
        p.tenant_id === tenant.id &&
        (p.barcode === payload.barcode.trim() ||
          p.sku.toLowerCase() === payload.barcode.trim().toLowerCase())
    );
    if (!prod) {
      throw new Error(`No product matched barcode "${payload.barcode}" in ${tenant.name}.`);
    }

    const wh = db.warehouses.find(
      (w) => w.id === payload.warehouse_id && w.tenant_id === tenant.id
    );
    if (!wh) throw new Error("Warehouse not found.");

    let level = db.levels.find(
      (l) =>
        l.tenant_id === tenant.id &&
        l.warehouse_id === wh.id &&
        l.product_id === prod.id
    );
    if (!level) {
      level = {
        tenant_id: tenant.id,
        warehouse_id: wh.id,
        product_id: prod.id,
        quantity: 0,
        low_stock_notified_at: null,
      };
      db.levels.push(level);
    }

    const previous_quantity = level.quantity;
    let delta = 0;
    let new_quantity = previous_quantity;

    if (payload.action === "IN") {
      delta = Math.abs(payload.quantity);
      new_quantity = previous_quantity + delta;
    } else if (payload.action === "OUT") {
      delta = -Math.abs(payload.quantity);
      new_quantity = previous_quantity + delta;
      if (new_quantity < 0) {
        throw new Error(
          `Insufficient stock (409 Conflict): only ${previous_quantity} units available in ${wh.code}.`
        );
      }
    } else {
      // ADJUSTMENT sets exact target quantity
      new_quantity = Math.max(0, payload.quantity);
      delta = new_quantity - previous_quantity;
    }

    level.quantity = new_quantity;

    // Idempotent low-stock alert tracking (mirrors Celery worker logic)
    let low_stock_alert_triggered = false;
    if (new_quantity <= prod.reorder_threshold) {
      if (!level.low_stock_notified_at) {
        level.low_stock_notified_at = new Date().toISOString();
        low_stock_alert_triggered = true;
      }
    } else if (level.low_stock_notified_at) {
      // Stock replenished above threshold - reset notification flag
      level.low_stock_notified_at = null;
    }

    const movement: StockMovement = {
      id: uid("mov"),
      tenant_id: tenant.id,
      warehouse_id: wh.id,
      warehouse_name: wh.name,
      product_id: prod.id,
      product_sku: prod.sku,
      product_name: prod.name,
      delta,
      movement_type: payload.action,
      actor_email: user.email,
      note:
        payload.note?.trim() ||
        `Barcode scan (${payload.action}) at ${wh.code}`,
      created_at: new Date().toISOString(),
    };
    db.movements.unshift(movement);
    saveDb(db);

    return {
      product: hydrateProduct(db, prod),
      warehouse_id: wh.id,
      previous_quantity,
      new_quantity,
      movement,
      low_stock_alert_triggered,
    };
  },

  async transferStock(payload: TransferRequest): Promise<{ ok: boolean }> {
    await delay(200);
    const { tenant, user } = getActiveSession();
    const db = loadDb();

    if (payload.from_warehouse_id === payload.to_warehouse_id) {
      throw new Error("Source and destination warehouses must be different.");
    }
    if (payload.quantity <= 0) {
      throw new Error("Transfer quantity must be greater than zero.");
    }

    const prod = db.products.find(
      (p) => p.id === payload.product_id && p.tenant_id === tenant.id
    );
    const fromWh = db.warehouses.find(
      (w) => w.id === payload.from_warehouse_id && w.tenant_id === tenant.id
    );
    const toWh = db.warehouses.find(
      (w) => w.id === payload.to_warehouse_id && w.tenant_id === tenant.id
    );
    if (!prod || !fromWh || !toWh) {
      throw new Error("Invalid product or warehouse selection.");
    }

    const fromLevel = db.levels.find(
      (l) =>
        l.tenant_id === tenant.id &&
        l.warehouse_id === fromWh.id &&
        l.product_id === prod.id
    );
    if (!fromLevel || fromLevel.quantity < payload.quantity) {
      throw new Error(
        `Insufficient stock in ${fromWh.name} (${fromLevel?.quantity ?? 0} available).`
      );
    }

    let toLevel = db.levels.find(
      (l) =>
        l.tenant_id === tenant.id &&
        l.warehouse_id === toWh.id &&
        l.product_id === prod.id
    );
    if (!toLevel) {
      toLevel = {
        tenant_id: tenant.id,
        warehouse_id: toWh.id,
        product_id: prod.id,
        quantity: 0,
        low_stock_notified_at: null,
      };
      db.levels.push(toLevel);
    }

    fromLevel.quantity -= payload.quantity;
    toLevel.quantity += payload.quantity;

    if (fromLevel.quantity <= prod.reorder_threshold && !fromLevel.low_stock_notified_at) {
      fromLevel.low_stock_notified_at = new Date().toISOString();
    }
    if (toLevel.quantity > prod.reorder_threshold) {
      toLevel.low_stock_notified_at = null;
    }

    const now = new Date().toISOString();
    const noteBase = payload.note?.trim() ? ` - ${payload.note.trim()}` : "";

    db.movements.unshift(
      {
        id: uid("mov"),
        tenant_id: tenant.id,
        warehouse_id: toWh.id,
        warehouse_name: toWh.name,
        product_id: prod.id,
        product_sku: prod.sku,
        product_name: prod.name,
        delta: payload.quantity,
        movement_type: "TRANSFER",
        actor_email: user.email,
        note: `Transfer IN from ${fromWh.code}${noteBase}`,
        created_at: now,
      },
      {
        id: uid("mov"),
        tenant_id: tenant.id,
        warehouse_id: fromWh.id,
        warehouse_name: fromWh.name,
        product_id: prod.id,
        product_sku: prod.sku,
        product_name: prod.name,
        delta: -payload.quantity,
        movement_type: "TRANSFER",
        actor_email: user.email,
        note: `Transfer OUT to ${toWh.code}${noteBase}`,
        created_at: now,
      }
    );

    saveDb(db);
    return { ok: true };
  },

  async getMovements(): Promise<StockMovement[]> {
    await delay(140);
    const { tenant } = getActiveSession();
    const db = loadDb();
    return db.movements
      .filter((m) => m.tenant_id === tenant.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async getReports(): Promise<ReportJob[]> {
    await delay(120);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const now = Date.now();
    let changed = false;

    const tenantReports = db.reports
      .filter((r) => r.tenant_id === tenant.id)
      .map((r) => {
        // Simulate Celery worker progression over time
        if (r.queued_at_ms && r.status !== "completed" && r.status !== "failed") {
          const elapsed = now - r.queued_at_ms;
          if (elapsed > 2600) {
            r.status = "completed";
            r.completed_at = new Date().toISOString();
            changed = true;
          } else if (elapsed > 900 && r.status === "pending") {
            r.status = "processing";
            changed = true;
          }
        }
        const file_url =
          r.status === "completed" ? buildReportPdf(db, r) : null;
        return { ...r, file_url };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    if (changed) saveDb(db);
    return tenantReports;
  },

  async generateReport(payload: GenerateReportRequest): Promise<ReportJob> {
    await delay(150);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const wh = payload.warehouse_id
      ? db.warehouses.find((w) => w.id === payload.warehouse_id && w.tenant_id === tenant.id)
      : null;

    const job: StoredReportJob = {
      id: uid("rep"),
      tenant_id: tenant.id,
      report_type: payload.report_type,
      warehouse_id: wh?.id ?? null,
      warehouse_name: wh?.name ?? "All Warehouses",
      status: "pending",
      file_url: null,
      error_message: null,
      created_at: new Date().toISOString(),
      completed_at: null,
      queued_at_ms: Date.now(),
    };
    db.reports.unshift(job);
    saveDb(db);
    return job;
  },

  async updateAlertSettings(payload: UpdateAlertSettingsRequest): Promise<Tenant> {
    await delay(160);
    const session = getActiveSession();
    const db = loadDb();
    const tenant = db.tenants.find((t) => t.id === session.tenant.id);
    if (!tenant) throw new Error("Tenant not found.");

    tenant.alert_email = payload.alert_email.trim();
    tenant.daily_digest_enabled = payload.daily_digest_enabled;
    saveDb(db);

    const updatedSession: AuthSession = { ...session, tenant };
    localStorage.setItem(SESSION_KEY, JSON.stringify(updatedSession));
    return tenant;
  },

  async triggerStockSweep(): Promise<{
    low_stock_found: number;
    alert_email: string;
  }> {
    await delay(300);
    const { tenant } = getActiveSession();
    const db = loadDb();
    const prodMap = new Map(
      db.products
        .filter((p) => p.tenant_id === tenant.id)
        .map((p) => [p.id, p])
    );

    let lowStockFound = 0;
    const now = new Date().toISOString();
    for (const lvl of db.levels) {
      if (lvl.tenant_id !== tenant.id) continue;
      const prod = prodMap.get(lvl.product_id);
      if (prod && lvl.quantity <= prod.reorder_threshold) {
        lowStockFound += 1;
        lvl.low_stock_notified_at = now;
      }
    }
    saveDb(db);
    return {
      low_stock_found: lowStockFound,
      alert_email: tenant.alert_email,
    };
  },

  async getDashboardAnalytics(): Promise<DashboardAnalytics> {
    await delay(160);
    const { tenant } = getActiveSession();
    const db = loadDb();

    const tenantProducts = db.products.filter((p) => p.tenant_id === tenant.id);
    const tenantWarehouses = db.warehouses.filter((w) => w.tenant_id === tenant.id);
    const tenantLevels = db.levels.filter((l) => l.tenant_id === tenant.id);
    const tenantMovements = db.movements
      .filter((m) => m.tenant_id === tenant.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const prodMap = new Map(tenantProducts.map((p) => [p.id, p]));
    const whMap = new Map(tenantWarehouses.map((w) => [w.id, w]));

    let total_valuation = 0;
    const low_stock_items: LowStockWatchItem[] = [];

    for (const lvl of tenantLevels) {
      const prod = prodMap.get(lvl.product_id);
      const wh = whMap.get(lvl.warehouse_id);
      if (!prod || !wh) continue;
      total_valuation += lvl.quantity * prod.unit_cost;
      if (lvl.quantity <= prod.reorder_threshold) {
        low_stock_items.push({
          product_id: prod.id,
          sku: prod.sku,
          barcode: prod.barcode,
          name: prod.name,
          warehouse_id: wh.id,
          warehouse_name: wh.name,
          quantity: lvl.quantity,
          reorder_threshold: prod.reorder_threshold,
          alert_sent: Boolean(lvl.low_stock_notified_at),
        });
      }
    }

    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const scans_24h = tenantMovements.filter(
      (m) => new Date(m.created_at).getTime() >= cutoff24h
    ).length;

    // 14-day movement velocity buckets
    const velocity_14d: VelocityPoint[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      let stock_in = 0;
      let stock_out = 0;
      for (const m of tenantMovements) {
        if (m.created_at.slice(0, 10) === key) {
          if (m.delta > 0) stock_in += m.delta;
          if (m.delta < 0) stock_out += Math.abs(m.delta);
        }
      }
      velocity_14d.push({ date: label, stock_in, stock_out });
    }

    const warehouse_distribution: WarehouseDistributionPoint[] =
      tenantWarehouses.map((wh) => {
        const wLevels = tenantLevels.filter((l) => l.warehouse_id === wh.id);
        let valuation = 0;
        let units = 0;
        let low_stock = 0;
        for (const lvl of wLevels) {
          const prod = prodMap.get(lvl.product_id);
          if (!prod) continue;
          valuation += lvl.quantity * prod.unit_cost;
          units += lvl.quantity;
          if (lvl.quantity <= prod.reorder_threshold) low_stock += 1;
        }
        return {
          warehouse_id: wh.id,
          name: wh.code,
          valuation: Math.round(valuation),
          units,
          low_stock,
        };
      });

    return {
      kpis: {
        total_valuation: Number(total_valuation.toFixed(2)),
        active_skus: tenantProducts.length,
        low_stock_count: low_stock_items.length,
        scans_24h,
      },
      velocity_14d,
      warehouse_distribution,
      low_stock_items: low_stock_items.sort((a, b) => a.quantity - b.quantity),
      recent_movements: tenantMovements.slice(0, 8),
    };
  },
};

