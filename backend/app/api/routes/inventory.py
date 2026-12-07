from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentContext, get_current_context
from app.core.database import set_tenant_context
from app.models.entities import InventoryLevel, Product, StockMovement, Warehouse
from app.schemas.contracts import (
    ScanRequest,
    ScanResponseOut,
    StockMovementOut,
    TransferRequest,
    TransferResponseOut,
)
from app.services.alerts import enqueue_low_stock_alert
from app.services.inventory_helpers import (
    ensure_inventory_level_row,
    format_movements,
    hydrate_product,
)

router = APIRouter(prefix="/inventory", tags=["inventory"])


@router.post("/scan", response_model=ScanResponseOut)
def scan_inventory(
    payload: ScanRequest,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db
    code = payload.barcode.strip().lower()

    if payload.action in ("IN", "OUT") and payload.quantity <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quantity must be greater than zero for IN and OUT scans.",
        )

    product = db.scalar(
        select(Product).where(
            or_(
                func.lower(Product.barcode) == code,
                func.lower(Product.sku) == code,
            )
        )
    )
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f'No product matched barcode "{payload.barcode}" in {ctx.tenant.name}.',
        )

    warehouse = db.scalar(
        select(Warehouse).where(Warehouse.id == payload.warehouse_id)
    )
    if not warehouse:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target warehouse not found in active tenant.",
        )

    # Guarantee row exists, then acquire PostgreSQL row-level lock
    ensure_inventory_level_row(
        db,
        tenant_id=ctx.tenant.id,
        warehouse_id=warehouse.id,
        product_id=product.id,
    )
    level = db.scalar(
        select(InventoryLevel)
        .where(
            InventoryLevel.warehouse_id == warehouse.id,
            InventoryLevel.product_id == product.id,
        )
        .with_for_update()
    )
    assert level is not None

    previous_quantity = level.quantity
    if payload.action == "IN":
        delta = abs(payload.quantity)
        new_quantity = previous_quantity + delta
    elif payload.action == "OUT":
        delta = -abs(payload.quantity)
        new_quantity = previous_quantity + delta
        if new_quantity < 0:
            wh_code = warehouse.code
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Insufficient stock (409 Conflict): only {previous_quantity} units available in {wh_code}.",
            )
    else:
        new_quantity = max(0, payload.quantity)
        delta = new_quantity - previous_quantity

    level.quantity = new_quantity

    low_stock_alert_triggered = False
    if new_quantity <= product.reorder_threshold:
        if level.low_stock_notified_at is None:
            level.low_stock_notified_at = datetime.now(timezone.utc)
            low_stock_alert_triggered = True
    elif level.low_stock_notified_at is not None:
        level.low_stock_notified_at = None

    movement = StockMovement(
        tenant_id=ctx.tenant.id,
        warehouse_id=warehouse.id,
        product_id=product.id,
        delta=delta,
        movement_type=payload.action,
        actor_email=ctx.user.email,
        note=(payload.note or "").strip()
        or f"Barcode scan ({payload.action}) at {warehouse.code}",
    )
    db.add(movement)
    db.commit()

    if low_stock_alert_triggered:
        enqueue_low_stock_alert(
            tenant_id=ctx.tenant.id,
            product_id=product.id,
            warehouse_id=warehouse.id,
            current_quantity=new_quantity,
        )

    set_tenant_context(db, ctx.tenant.id)
    hydrated_product = hydrate_product(db, product)
    formatted_movement = format_movements(db, [movement])[0]

    return ScanResponseOut(
        product=hydrated_product,
        warehouse_id=warehouse.id,
        previous_quantity=previous_quantity,
        new_quantity=new_quantity,
        movement=formatted_movement,
        low_stock_alert_triggered=low_stock_alert_triggered,
    )


@router.post("/transfer", response_model=TransferResponseOut)
def transfer_stock(
    payload: TransferRequest,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db

    if payload.from_warehouse_id == payload.to_warehouse_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source and destination warehouses must be different.",
        )

    product = db.scalar(select(Product).where(Product.id == payload.product_id))
    from_wh = db.scalar(
        select(Warehouse).where(Warehouse.id == payload.from_warehouse_id)
    )
    to_wh = db.scalar(
        select(Warehouse).where(Warehouse.id == payload.to_warehouse_id)
    )
    if not product or not from_wh or not to_wh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invalid product or warehouse selection.",
        )

    # Ensure both rows exist, then lock in deterministic warehouse_id order to prevent deadlocks
    for wh_id in sorted([from_wh.id, to_wh.id]):
        ensure_inventory_level_row(
            db,
            tenant_id=ctx.tenant.id,
            warehouse_id=wh_id,
            product_id=product.id,
        )

    locked_levels = db.scalars(
        select(InventoryLevel)
        .where(
            InventoryLevel.product_id == product.id,
            InventoryLevel.warehouse_id.in_([from_wh.id, to_wh.id]),
        )
        .order_by(InventoryLevel.warehouse_id.asc())
        .with_for_update()
    ).all()

    level_map = {lvl.warehouse_id: lvl for lvl in locked_levels}
    from_level = level_map[from_wh.id]
    to_level = level_map[to_wh.id]

    if from_level.quantity < payload.quantity:
        from_wh_name = from_wh.name
        available_qty = from_level.quantity
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Insufficient stock in {from_wh_name} ({available_qty} available).",
        )

    from_level.quantity -= payload.quantity
    to_level.quantity += payload.quantity

    alert_triggered = False
    if from_level.quantity <= product.reorder_threshold:
        if from_level.low_stock_notified_at is None:
            from_level.low_stock_notified_at = datetime.now(timezone.utc)
            alert_triggered = True
    if to_level.quantity > product.reorder_threshold:
        to_level.low_stock_notified_at = None

    note_suffix = f" - {payload.note.strip()}" if payload.note and payload.note.strip() else ""
    now = datetime.now(timezone.utc)

    db.add_all(
        [
            StockMovement(
                tenant_id=ctx.tenant.id,
                warehouse_id=from_wh.id,
                product_id=product.id,
                delta=-payload.quantity,
                movement_type="TRANSFER",
                actor_email=ctx.user.email,
                note=f"Transfer OUT to {to_wh.code}{note_suffix}",
                created_at=now,
            ),
            StockMovement(
                tenant_id=ctx.tenant.id,
                warehouse_id=to_wh.id,
                product_id=product.id,
                delta=payload.quantity,
                movement_type="TRANSFER",
                actor_email=ctx.user.email,
                note=f"Transfer IN from {from_wh.code}{note_suffix}",
                created_at=now,
            ),
        ]
    )
    db.commit()

    if alert_triggered:
        enqueue_low_stock_alert(
            tenant_id=ctx.tenant.id,
            product_id=product.id,
            warehouse_id=from_wh.id,
            current_quantity=from_level.quantity,
        )

    return TransferResponseOut(ok=True)


@router.get("/movements", response_model=list[StockMovementOut])
def list_movements(ctx: CurrentContext = Depends(get_current_context)):
    movements = ctx.db.scalars(
        select(StockMovement)
        .order_by(StockMovement.created_at.desc())
        .limit(500)
    ).all()
    return format_movements(ctx.db, list(movements))


