from datetime import datetime, timedelta, timezone
from sqlalchemy import func, select

from app.core.database import SessionLocal, set_tenant_context
from app.core.rls import init_schema_and_rls
from app.core.security import hash_password
from app.models.entities import (
    InventoryLevel,
    Product,
    StockMovement,
    Tenant,
    User,
    Warehouse,
)


def days_ago(days: int, hours: int = 0) -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=days, hours=hours)


def seed_database() -> None:
    init_schema_and_rls()

    with SessionLocal() as db:
        existing = db.scalar(select(func.count(Tenant.id)))
        if existing and existing > 0:
            print(f"[seed] Database already contains {existing} tenant(s). Skipping insert.")
        else:
            t1 = "ten_apex"
            t2 = "ten_nova"
            pw_hash = hash_password("password123")

            db.add_all(
                [
                    Tenant(
                        id=t1,
                        name="Apex Logistics Inc.",
                        plan_tier="pro",
                        alert_email="alerts@apexlogistics.io",
                        daily_digest_enabled=True,
                        created_at=days_ago(90),
                    ),
                    Tenant(
                        id=t2,
                        name="Nova Retail Group",
                        plan_tier="enterprise",
                        alert_email="supplychain@novaretail.io",
                        daily_digest_enabled=True,
                        created_at=days_ago(45),
                    ),
                    User(
                        id="usr_apex_admin",
                        tenant_id=t1,
                        full_name="Aarav Mehta",
                        email="admin@apexlogistics.io",
                        password_hash=pw_hash,
                        role="admin",
                    ),
                    User(
                        id="usr_nova_admin",
                        tenant_id=t2,
                        full_name="Priya Kapoor",
                        email="admin@novaretail.io",
                        password_hash=pw_hash,
                        role="admin",
                    ),
                ]
            )
            db.commit()

            # --- Seed Tenant 1 (Apex Logistics) under Tenant 1 RLS context ---
            set_tenant_context(db, t1)
            db.add_all(
                [
                    Warehouse(id="wh_apex_del", tenant_id=t1, name="North Hub - Delhi NCR", code="DEL-01", location="Ghaziabad, UP"),
                    Warehouse(id="wh_apex_bom", tenant_id=t1, name="West Port - Mumbai", code="BOM-02", location="Navi Mumbai, MH"),
                    Warehouse(id="wh_apex_blr", tenant_id=t1, name="South Tech Park - Bengaluru", code="BLR-03", location="Whitefield, KA"),
                    Product(id="prd_a1", tenant_id=t1, sku="APX-SCN-100", barcode="8901234560011", name="Zebra Wireless 2D Barcode Scanner", category="Hardware", unit_cost=185.0, reorder_threshold=15),
                    Product(id="prd_a2", tenant_id=t1, sku="APX-LBL-406", barcode="8901234560028", name="Thermal Shipping Labels (4x6, 1000 Roll)", category="Consumables", unit_cost=24.5, reorder_threshold=40),
                    Product(id="prd_a3", tenant_id=t1, sku="APX-PLT-220", barcode="8901234560035", name="Heavy-Duty HDPE Euro Pallet", category="Storage", unit_cost=52.0, reorder_threshold=25),
                    Product(id="prd_a4", tenant_id=t1, sku="APX-WRP-880", barcode="8901234560042", name="Industrial Stretch Wrap Film (80 Gauge)", category="Packaging", unit_cost=19.75, reorder_threshold=30),
                    Product(id="prd_a5", tenant_id=t1, sku="APX-RFD-512", barcode="8901234560059", name="UHF RFID Pallet Tags (Pack of 50)", category="Tracking", unit_cost=68.0, reorder_threshold=20),
                    Product(id="prd_a6", tenant_id=t1, sku="APX-BAT-900", barcode="8901234560066", name="Lithium Forklift Sensor Battery Pack", category="Power", unit_cost=142.0, reorder_threshold=10),
                    Product(id="prd_a7", tenant_id=t1, sku="APX-CRN-310", barcode="8901234560073", name="Corrugated Heavy Export Carton (L)", category="Packaging", unit_cost=4.2, reorder_threshold=120),
                    Product(id="prd_a8", tenant_id=t1, sku="APX-GLV-045", barcode="8901234560080", name="Cut-Resistant Warehouse Gloves (Pair)", category="Safety", unit_cost=12.0, reorder_threshold=35),
                ]
            )
            db.flush()

            db.add_all(
                [
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_del", product_id="prd_a1", quantity=26, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_bom", product_id="prd_a1", quantity=11, low_stock_notified_at=days_ago(1)),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_del", product_id="prd_a2", quantity=18, low_stock_notified_at=days_ago(0, 5)),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_blr", product_id="prd_a2", quantity=64, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_del", product_id="prd_a3", quantity=82, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_bom", product_id="prd_a3", quantity=44, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_del", product_id="prd_a4", quantity=22, low_stock_notified_at=days_ago(0, 3)),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_blr", product_id="prd_a4", quantity=58, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_bom", product_id="prd_a5", quantity=37, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_blr", product_id="prd_a5", quantity=14, low_stock_notified_at=days_ago(1, 2)),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_del", product_id="prd_a6", quantity=7, low_stock_notified_at=days_ago(0, 8)),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_del", product_id="prd_a7", quantity=290, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_bom", product_id="prd_a7", quantity=165, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t1, warehouse_id="wh_apex_blr", product_id="prd_a8", quantity=48, low_stock_notified_at=None),
                ]
            )

            apex_moves = [
                (13, "wh_apex_del", "prd_a7", 140, "IN", "Supplier dock intake"),
                (12, "wh_apex_bom", "prd_a3", -18, "OUT", "Outbound order dispatch"),
                (11, "wh_apex_del", "prd_a2", 60, "IN", "Supplier dock intake"),
                (10, "wh_apex_blr", "prd_a5", -14, "OUT", "Outbound order dispatch"),
                (9, "wh_apex_del", "prd_a4", 45, "IN", "Supplier dock intake"),
                (8, "wh_apex_bom", "prd_a7", -55, "OUT", "Outbound order dispatch"),
                (7, "wh_apex_del", "prd_a1", 12, "IN", "Hardware replenishment"),
                (6, "wh_apex_blr", "prd_a8", -20, "OUT", "Outbound safety kit dispatch"),
                (5, "wh_apex_del", "prd_a3", 35, "IN", "Supplier dock intake"),
                (4, "wh_apex_bom", "prd_a1", -6, "OUT", "Field depot allocation"),
                (3, "wh_apex_del", "prd_a4", -28, "OUT", "Outbound order dispatch"),
                (2, "wh_apex_blr", "prd_a2", 40, "IN", "Supplier dock intake"),
                (1, "wh_apex_del", "prd_a6", -5, "OUT", "Forklift bay replacement"),
                (0, "wh_apex_del", "prd_a2", -24, "OUT", "Express order fulfillment"),
                (0, "wh_apex_bom", "prd_a7", 50, "IN", "Container arrival"),
            ]
            for idx, (d, wh, pid, delta, mtype, note) in enumerate(apex_moves):
                db.add(
                    StockMovement(
                        tenant_id=t1,
                        warehouse_id=wh,
                        product_id=pid,
                        delta=delta,
                        movement_type=mtype,
                        actor_email="admin@apexlogistics.io",
                        note=note,
                        created_at=days_ago(d, idx % 6),
                    )
                )
            db.commit()

            # --- Seed Tenant 2 (Nova Retail) under Tenant 2 RLS context ---
            set_tenant_context(db, t2)
            db.add_all(
                [
                    Warehouse(id="wh_nova_hyd", tenant_id=t2, name="Nova Central Fulfillment", code="HYD-01", location="Hyderabad, TS"),
                    Warehouse(id="wh_nova_pun", tenant_id=t2, name="Nova West Distribution", code="PNQ-02", location="Pune, MH"),
                    Product(id="prd_n1", tenant_id=t2, sku="NVA-EAR-201", barcode="8909876540014", name="NovaPulse ANC Wireless Earbuds", category="Audio", unit_cost=49.0, reorder_threshold=30),
                    Product(id="prd_n2", tenant_id=t2, sku="NVA-KBD-750", barcode="8909876540021", name="Mechanical 75% Tactile Keyboard", category="Peripherals", unit_cost=74.0, reorder_threshold=20),
                    Product(id="prd_n3", tenant_id=t2, sku="NVA-CHG-100", barcode="8909876540038", name="100W GaN Dual USB-C Fast Charger", category="Accessories", unit_cost=28.5, reorder_threshold=45),
                    Product(id="prd_n4", tenant_id=t2, sku="NVA-HUB-410", barcode="8909876540045", name="Thunderbolt 4 8-Port Aluminum Dock", category="Peripherals", unit_cost=112.0, reorder_threshold=12),
                ]
            )
            db.flush()

            db.add_all(
                [
                    InventoryLevel(tenant_id=t2, warehouse_id="wh_nova_hyd", product_id="prd_n1", quantity=95, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t2, warehouse_id="wh_nova_pun", product_id="prd_n1", quantity=21, low_stock_notified_at=days_ago(0, 6)),
                    InventoryLevel(tenant_id=t2, warehouse_id="wh_nova_hyd", product_id="prd_n2", quantity=42, low_stock_notified_at=None),
                    InventoryLevel(tenant_id=t2, warehouse_id="wh_nova_pun", product_id="prd_n3", quantity=16, low_stock_notified_at=days_ago(1)),
                    InventoryLevel(tenant_id=t2, warehouse_id="wh_nova_hyd", product_id="prd_n4", quantity=28, low_stock_notified_at=None),
                ]
            )

            nova_moves = [
                (6, "wh_nova_hyd", "prd_n1", 80, "IN", "Batch replenishment"),
                (4, "wh_nova_pun", "prd_n3", -32, "OUT", "E-commerce fulfillment"),
                (2, "wh_nova_hyd", "prd_n2", 25, "IN", "Supplier dock intake"),
                (0, "wh_nova_pun", "prd_n1", -15, "OUT", "Retail store dispatch"),
            ]
            for idx, (d, wh, pid, delta, mtype, note) in enumerate(nova_moves):
                db.add(
                    StockMovement(
                        tenant_id=t2,
                        warehouse_id=wh,
                        product_id=pid,
                        delta=delta,
                        movement_type=mtype,
                        actor_email="admin@novaretail.io",
                        note=note,
                        created_at=days_ago(d, idx % 4),
                    )
                )
            db.commit()
            print("[seed] Seeded Apex Logistics Inc. and Nova Retail Group successfully.")

    # --- Automated PostgreSQL RLS Isolation Verification ---
    with SessionLocal() as db:
        no_ctx_count = db.scalar(select(func.count(Product.id)))
        db.commit()

        set_tenant_context(db, "ten_apex")
        apex_count = db.scalar(select(func.count(Product.id)))
        db.commit()

        set_tenant_context(db, "ten_nova")
        nova_count = db.scalar(select(func.count(Product.id)))
        db.commit()

        print(
            f"[rls-check] Products visible -> no-context: {no_ctx_count} | "
            f"ten_apex: {apex_count} | ten_nova: {nova_count}"
        )
        assert no_ctx_count == 0, "RLS FAIL: rows visible without tenant context!"
        assert apex_count == 8, f"RLS FAIL: expected 8 Apex products, got {apex_count}"
        assert nova_count == 4, f"RLS FAIL: expected 4 Nova products, got {nova_count}"
        print("[rls-check] PASSED: PostgreSQL FORCE ROW LEVEL SECURITY is actively enforced.")


if __name__ == "__main__":
    seed_database()
