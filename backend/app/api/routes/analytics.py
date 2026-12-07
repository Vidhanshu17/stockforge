from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.api.deps import CurrentContext, get_current_context
from app.models.entities import InventoryLevel, Product, StockMovement, Warehouse
from app.schemas.contracts import (
    DashboardAnalyticsOut,
    DashboardKPIsOut,
    LowStockWatchItemOut,
    VelocityPointOut,
    WarehouseDistributionPointOut,
)
from app.services.inventory_helpers import format_movements

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/dashboard", response_model=DashboardAnalyticsOut)
def get_dashboard_analytics(ctx: CurrentContext = Depends(get_current_context)):
    db = ctx.db

    products = db.scalars(select(Product)).all()
    warehouses = db.scalars(select(Warehouse).order_by(Warehouse.created_at.asc())).all()
    levels = db.scalars(select(InventoryLevel)).all()
    movements = db.scalars(
        select(StockMovement).order_by(StockMovement.created_at.desc())
    ).all()

    prod_map = {p.id: p for p in products}
    wh_map = {w.id: w for w in warehouses}

    total_valuation = 0.0
    low_stock_items: list[LowStockWatchItemOut] = []

    for lvl in levels:
        prod = prod_map.get(lvl.product_id)
        wh = wh_map.get(lvl.warehouse_id)
        if not prod or not wh:
            continue
        total_valuation += lvl.quantity * float(prod.unit_cost)
        if lvl.quantity <= prod.reorder_threshold:
            low_stock_items.append(
                LowStockWatchItemOut(
                    product_id=prod.id,
                    sku=prod.sku,
                    barcode=prod.barcode,
                    name=prod.name,
                    warehouse_id=wh.id,
                    warehouse_name=wh.name,
                    quantity=lvl.quantity,
                    reorder_threshold=prod.reorder_threshold,
                    alert_sent=lvl.low_stock_notified_at is not None,
                )
            )

    low_stock_items.sort(key=lambda item: item.quantity)

    now = datetime.now(timezone.utc)
    cutoff_24h = now - timedelta(hours=24)
    scans_24h = sum(
        1
        for m in movements
        if m.created_at.astimezone(timezone.utc) >= cutoff_24h
    )

    # 14-day Stock In vs Stock Out velocity buckets
    daily_buckets: dict[str, list[int]] = {}
    day_order: list[tuple[str, str]] = []
    for offset in range(13, -1, -1):
        day_dt = now - timedelta(days=offset)
        key = day_dt.strftime("%Y-%m-%d")
        label = f"{day_dt.strftime('%b')} {day_dt.day}"
        daily_buckets[key] = [0, 0]
        day_order.append((key, label))

    for m in movements:
        key = m.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        if key in daily_buckets:
            if m.delta > 0:
                daily_buckets[key][0] += m.delta
            elif m.delta < 0:
                daily_buckets[key][1] += abs(m.delta)

    velocity_14d = [
        VelocityPointOut(
            date=label,
            stock_in=daily_buckets[key][0],
            stock_out=daily_buckets[key][1],
        )
        for key, label in day_order
    ]

    # Warehouse valuation distribution
    levels_by_wh: dict[str, list[InventoryLevel]] = {}
    for lvl in levels:
        levels_by_wh.setdefault(lvl.warehouse_id, []).append(lvl)

    warehouse_distribution: list[WarehouseDistributionPointOut] = []
    for wh in warehouses:
        val = 0.0
        units = 0
        low_cnt = 0
        for lvl in levels_by_wh.get(wh.id, []):
            prod = prod_map.get(lvl.product_id)
            if not prod:
                continue
            val += lvl.quantity * float(prod.unit_cost)
            units += lvl.quantity
            if lvl.quantity <= prod.reorder_threshold:
                low_cnt += 1
        warehouse_distribution.append(
            WarehouseDistributionPointOut(
                warehouse_id=wh.id,
                name=wh.code,
                valuation=round(val),
                units=units,
                low_stock=low_cnt,
            )
        )

    recent_movements = format_movements(db, list(movements[:8]))

    return DashboardAnalyticsOut(
        kpis=DashboardKPIsOut(
            total_valuation=round(total_valuation, 2),
            active_skus=len(products),
            low_stock_count=len(low_stock_items),
            scans_24h=scans_24h,
        ),
        velocity_14d=velocity_14d,
        warehouse_distribution=warehouse_distribution,
        low_stock_items=low_stock_items,
        recent_movements=recent_movements,
    )
