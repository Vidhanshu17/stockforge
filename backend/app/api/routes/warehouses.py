from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentContext, get_current_context
from app.models.entities import InventoryLevel, Product, Warehouse
from app.schemas.contracts import CreateWarehouseRequest, WarehouseOut

router = APIRouter(prefix="/warehouses", tags=["warehouses"])


@router.get("", response_model=list[WarehouseOut])
def list_warehouses(ctx: CurrentContext = Depends(get_current_context)):
    db = ctx.db
    warehouses = db.scalars(select(Warehouse).order_by(Warehouse.created_at.asc())).all()
    products = {p.id: p for p in db.scalars(select(Product)).all()}
    levels = db.scalars(select(InventoryLevel)).all()

    levels_by_wh: dict[str, list[InventoryLevel]] = {}
    for lvl in levels:
        levels_by_wh.setdefault(lvl.warehouse_id, []).append(lvl)

    results: list[WarehouseOut] = []
    for w in warehouses:
        w_levels = levels_by_wh.get(w.id, [])
        total_units = 0
        low_stock_count = 0
        total_valuation = 0.0
        for lvl in w_levels:
            prod = products.get(lvl.product_id)
            if not prod:
                continue
            total_units += lvl.quantity
            total_valuation += lvl.quantity * float(prod.unit_cost)
            if lvl.quantity <= prod.reorder_threshold:
                low_stock_count += 1

        results.append(
            WarehouseOut(
                id=w.id,
                tenant_id=w.tenant_id,
                name=w.name,
                code=w.code,
                location=w.location,
                total_skus=len(w_levels),
                total_units=total_units,
                low_stock_count=low_stock_count,
                total_valuation=round(total_valuation, 2),
            )
        )
    return results


@router.post("", response_model=WarehouseOut, status_code=status.HTTP_201_CREATED)
def create_warehouse(
    payload: CreateWarehouseRequest,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db
    wh = Warehouse(
        tenant_id=ctx.tenant.id,
        name=payload.name.strip(),
        code=payload.code.strip().upper(),
        location=payload.location.strip(),
    )
    db.add(wh)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Warehouse code '{payload.code.strip().upper()}' already exists in this tenant.",
        )

    return WarehouseOut(
        id=wh.id,
        tenant_id=wh.tenant_id,
        name=wh.name,
        code=wh.code,
        location=wh.location,
        total_skus=0,
        total_units=0,
        low_stock_count=0,
        total_valuation=0.0,
    )
