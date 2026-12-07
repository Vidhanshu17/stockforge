from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.entities import (
    InventoryLevel,
    Product,
    StockMovement,
    Warehouse,
    gen_id,
)
from app.schemas.contracts import (
    InventoryLevelSummaryOut,
    ProductOut,
    StockMovementOut,
)


def ensure_inventory_level_row(
    db: Session,
    *,
    tenant_id: str,
    warehouse_id: str,
    product_id: str,
) -> None:
    """Race-safe upsert ensuring an inventory_levels row exists before FOR UPDATE."""
    stmt = (
        pg_insert(InventoryLevel)
        .values(
            id=gen_id("lvl"),
            tenant_id=tenant_id,
            warehouse_id=warehouse_id,
            product_id=product_id,
            quantity=0,
            low_stock_notified_at=None,
        )
        .on_conflict_do_nothing(
            index_elements=["warehouse_id", "product_id"]
        )
    )
    db.execute(stmt)


def hydrate_products(
    db: Session,
    products: list[Product],
) -> list[ProductOut]:
    if not products:
        return []

    warehouses = db.scalars(select(Warehouse)).all()
    wh_map = {w.id: w.name for w in warehouses}

    product_ids = [p.id for p in products]
    levels = db.scalars(
        select(InventoryLevel).where(InventoryLevel.product_id.in_(product_ids))
    ).all()

    levels_by_product: dict[str, list[InventoryLevel]] = {}
    for lvl in levels:
        levels_by_product.setdefault(lvl.product_id, []).append(lvl)

    result: list[ProductOut] = []
    for p in products:
        p_levels = levels_by_product.get(p.id, [])
        level_summaries = [
            InventoryLevelSummaryOut(
                warehouse_id=lvl.warehouse_id,
                warehouse_name=wh_map.get(lvl.warehouse_id, "Unknown Warehouse"),
                quantity=lvl.quantity,
                low_stock_notified_at=lvl.low_stock_notified_at,
            )
            for lvl in p_levels
        ]
        total_quantity = sum(lvl.quantity for lvl in p_levels)
        is_low_stock = (
            total_quantity <= p.reorder_threshold
            if not p_levels
            else any(lvl.quantity <= p.reorder_threshold for lvl in p_levels)
        )
        result.append(
            ProductOut(
                id=p.id,
                tenant_id=p.tenant_id,
                sku=p.sku,
                barcode=p.barcode,
                name=p.name,
                category=p.category,
                unit_cost=round(float(p.unit_cost), 2),
                reorder_threshold=p.reorder_threshold,
                total_quantity=total_quantity,
                is_low_stock=is_low_stock,
                levels=level_summaries,
            )
        )
    return result


def hydrate_product(db: Session, product: Product) -> ProductOut:
    return hydrate_products(db, [product])[0]


def format_movements(
    db: Session,
    movements: list[StockMovement],
) -> list[StockMovementOut]:
    if not movements:
        return []

    warehouses = {w.id: w.name for w in db.scalars(select(Warehouse)).all()}
    products = {p.id: p for p in db.scalars(select(Product)).all()}

    output: list[StockMovementOut] = []
    for m in movements:
        prod = products.get(m.product_id)
        output.append(
            StockMovementOut(
                id=m.id,
                tenant_id=m.tenant_id,
                warehouse_id=m.warehouse_id,
                warehouse_name=warehouses.get(m.warehouse_id, "Unknown Warehouse"),
                product_id=m.product_id,
                product_sku=prod.sku if prod else "UNKNOWN",
                product_name=prod.name if prod else "Deleted Product",
                delta=m.delta,
                movement_type=m.movement_type,  # type: ignore[arg-type]
                actor_email=m.actor_email,
                note=m.note,
                created_at=m.created_at,
            )
        )
    return output
