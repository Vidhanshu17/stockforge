from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentContext, get_current_context
from app.core.database import set_tenant_context
from app.models.entities import InventoryLevel, Product, StockMovement, Warehouse
from app.schemas.contracts import (
    CreateProductRequest,
    ProductOut,
    UpdateProductRequest,
)
from app.services.inventory_helpers import hydrate_product, hydrate_products

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=list[ProductOut])
def list_products(ctx: CurrentContext = Depends(get_current_context)):
    products = ctx.db.scalars(
        select(Product).order_by(Product.created_at.desc())
    ).all()
    return hydrate_products(ctx.db, list(products))


@router.get("/barcode/{barcode}", response_model=ProductOut | None)
def get_product_by_barcode(
    barcode: str,
    ctx: CurrentContext = Depends(get_current_context),
):
    code = barcode.strip().lower()
    product = ctx.db.scalar(
        select(Product).where(
            or_(
                func.lower(Product.barcode) == code,
                func.lower(Product.sku) == code,
            )
        )
    )
    if not product:
        return None
    return hydrate_product(ctx.db, product)


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: CreateProductRequest,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db
    sku_upper = payload.sku.strip().upper()
    barcode_clean = payload.barcode.strip()

    product = Product(
        tenant_id=ctx.tenant.id,
        sku=sku_upper,
        barcode=barcode_clean,
        name=payload.name.strip(),
        category=payload.category.strip(),
        unit_cost=round(float(payload.unit_cost), 2),
        reorder_threshold=payload.reorder_threshold,
    )
    db.add(product)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A product with this SKU or barcode already exists in your tenant.",
        )

    target_wh: Warehouse | None = None
    if payload.initial_warehouse_id:
        target_wh = db.scalar(
            select(Warehouse).where(Warehouse.id == payload.initial_warehouse_id)
        )
        if not target_wh:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected initial warehouse not found in this tenant.",
            )
    else:
        target_wh = db.scalar(
            select(Warehouse).order_by(Warehouse.created_at.asc()).limit(1)
        )

    if target_wh:
        init_qty = max(0, payload.initial_quantity)
        notified_at = (
            datetime.now(timezone.utc)
            if init_qty <= product.reorder_threshold
            else None
        )
        db.add(
            InventoryLevel(
                tenant_id=ctx.tenant.id,
                warehouse_id=target_wh.id,
                product_id=product.id,
                quantity=init_qty,
                low_stock_notified_at=notified_at,
            )
        )
        if init_qty > 0:
            db.add(
                StockMovement(
                    tenant_id=ctx.tenant.id,
                    warehouse_id=target_wh.id,
                    product_id=product.id,
                    delta=init_qty,
                    movement_type="IN",
                    actor_email=ctx.user.email,
                    note="Initial product stock onboarding",
                )
            )

    db.commit()
    set_tenant_context(db, ctx.tenant.id)
    return hydrate_product(db, product)


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str,
    payload: UpdateProductRequest,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db
    product = db.scalar(select(Product).where(Product.id == product_id))
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found in active tenant.",
        )

    if payload.name is not None:
        product.name = payload.name.strip()
    if payload.category is not None:
        product.category = payload.category.strip()
    if payload.unit_cost is not None:
        product.unit_cost = round(float(payload.unit_cost), 2)
    if payload.reorder_threshold is not None:
        product.reorder_threshold = payload.reorder_threshold

    db.commit()
    set_tenant_context(db, ctx.tenant.id)
    return hydrate_product(db, product)

