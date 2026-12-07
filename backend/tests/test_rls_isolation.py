from pathlib import Path
from typing import Callable

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import ProgrammingError

from app.core.database import SessionLocal, set_tenant_context
from app.core.security import create_report_download_token
from app.models.entities import (
    InventoryLevel,
    Product,
    ReportJob,
    StockMovement,
    Tenant,
    Warehouse,
)
from app.services.pdf_generator import render_report_pdf
from tests.conftest import TenantContext


def test_database_rls_blocks_unscoped_and_cross_tenant_queries(
    live_api_url: str,
    tenant_factory: Callable[[str], TenantContext],
) -> None:
    tenant_a = tenant_factory("Alpha")
    tenant_b = tenant_factory("Beta")

    # Seed a product + inventory level + movement in Tenant A
    create_resp = httpx.post(
        f"{live_api_url}/api/products",
        headers=tenant_a.headers,
        json={
            "sku": "ALP-RLS-001",
            "barcode": "9900112233441",
            "name": "RLS Protected Sensor",
            "category": "Hardware",
            "unit_cost": 45.0,
            "reorder_threshold": 5,
            "initial_warehouse_id": tenant_a.default_warehouse_id,
            "initial_quantity": 20,
        },
        timeout=10.0,
    )
    assert create_resp.status_code == 201, create_resp.text

    # 1. Without tenant context, PostgreSQL FORCE RLS must hide 100% of rows
    with SessionLocal() as db:
        for model in (Warehouse, Product, InventoryLevel, StockMovement, ReportJob):
            visible = db.scalar(select(func.count(model.id)))
            assert visible == 0, f"RLS leak: {model.__tablename__} returned {visible} rows with no tenant context"

    # 2. Tenant A sees its own rows; Tenant B sees zero of Tenant A's products
    with SessionLocal() as db:
        set_tenant_context(db, tenant_a.tenant_id)
        assert db.scalar(select(func.count(Product.id))) == 1
        db.commit()

        set_tenant_context(db, tenant_b.tenant_id)
        assert db.scalar(select(func.count(Product.id))) == 0
        db.commit()

    # 3. WITH CHECK policy must reject writing Tenant A rows while under Tenant B context
    with SessionLocal() as db:
        set_tenant_context(db, tenant_b.tenant_id)
        db.add(
            Warehouse(
                tenant_id=tenant_a.tenant_id,
                name="Spoofed Cross-Tenant Warehouse",
                code="SPOOF-99",
                location="Blocked",
            )
        )
        with pytest.raises(ProgrammingError) as exc_info:
            db.flush()
        assert "row-level security" in str(exc_info.value).lower()
        db.rollback()


def test_api_strict_cross_tenant_isolation(
    live_api_url: str,
    tenant_factory: Callable[[str], TenantContext],
) -> None:
    tenant_a = tenant_factory("Orbit")
    tenant_b = tenant_factory("Zenith")

    prod_resp = httpx.post(
        f"{live_api_url}/api/products",
        headers=tenant_a.headers,
        json={
            "sku": "ORB-ISO-777",
            "barcode": "9900777888991",
            "name": "Orbit Isolated Valve",
            "category": "Industrial",
            "unit_cost": 120.0,
            "reorder_threshold": 10,
            "initial_warehouse_id": tenant_a.default_warehouse_id,
            "initial_quantity": 30,
        },
        timeout=10.0,
    )
    assert prod_resp.status_code == 201
    prod_a = prod_resp.json()

    # Tenant B cannot list or look up Tenant A's product
    assert httpx.get(f"{live_api_url}/api/products", headers=tenant_b.headers).json() == []
    lookup = httpx.get(
        f"{live_api_url}/api/products/barcode/{prod_a['barcode']}",
        headers=tenant_b.headers,
    )
    assert lookup.status_code == 200
    assert lookup.json() is None

    # Tenant B cannot patch Tenant A's product
    patch_resp = httpx.patch(
        f"{live_api_url}/api/products/{prod_a['id']}",
        headers=tenant_b.headers,
        json={"unit_cost": 1.0},
    )
    assert patch_resp.status_code == 404

    # Tenant B cannot scan into Tenant A's warehouse or barcode
    scan_resp = httpx.post(
        f"{live_api_url}/api/inventory/scan",
        headers=tenant_b.headers,
        json={
            "barcode": prod_a["barcode"],
            "warehouse_id": tenant_a.default_warehouse_id,
            "action": "OUT",
            "quantity": 5,
        },
    )
    assert scan_resp.status_code == 404

    # Tenant B cannot transfer Tenant A's product into Tenant B's warehouse
    transfer_resp = httpx.post(
        f"{live_api_url}/api/inventory/transfer",
        headers=tenant_b.headers,
        json={
            "product_id": prod_a["id"],
            "from_warehouse_id": tenant_a.default_warehouse_id,
            "to_warehouse_id": tenant_b.default_warehouse_id,
            "quantity": 5,
        },
    )
    assert transfer_resp.status_code == 404

    # Tenant B sees zero audit movements from Tenant A
    mv_resp = httpx.get(f"{live_api_url}/api/inventory/movements", headers=tenant_b.headers)
    assert mv_resp.status_code == 200
    assert mv_resp.json() == []


def test_signed_report_download_enforces_tenant_and_job_binding(
    live_api_url: str,
    tenant_factory: Callable[[str], TenantContext],
) -> None:
    tenant_a = tenant_factory("ReportOwner")
    tenant_b = tenant_factory("ReportIntruder")

    pdf_path: Path | None = None
    try:
        with SessionLocal() as db:
            tenant_row = db.scalar(select(Tenant).where(Tenant.id == tenant_a.tenant_id))
            assert tenant_row is not None

            set_tenant_context(db, tenant_a.tenant_id)
            job = ReportJob(
                tenant_id=tenant_a.tenant_id,
                report_type="stock_valuation",
                warehouse_id=None,
                status="completed",
            )
            db.add(job)
            db.flush()

            rendered_path = render_report_pdf(db, tenant=tenant_row, job=job)
            pdf_path = Path(rendered_path)
            job.file_path = rendered_path
            job_id = job.id
            db.commit()

        # Valid tenant + job token downloads a real PDF
        valid_token = create_report_download_token(
            job_id=job_id,
            tenant_id=tenant_a.tenant_id,
        )
        ok_resp = httpx.get(
            f"{live_api_url}/api/reports/{job_id}/download",
            params={"token": valid_token},
            timeout=10.0,
        )
        assert ok_resp.status_code == 200
        assert ok_resp.headers["content-type"].startswith("application/pdf")
        assert ok_resp.content.startswith(b"%PDF-")

        # Token bound to Tenant B cannot fetch Tenant A's job (blocked by RLS -> 404)
        wrong_tenant_token = create_report_download_token(
            job_id=job_id,
            tenant_id=tenant_b.tenant_id,
        )
        rls_blocked = httpx.get(
            f"{live_api_url}/api/reports/{job_id}/download",
            params={"token": wrong_tenant_token},
            timeout=10.0,
        )
        assert rls_blocked.status_code == 404

        # Token bound to a different job_id is rejected as 401
        wrong_job_token = create_report_download_token(
            job_id="rep_other_job",
            tenant_id=tenant_a.tenant_id,
        )
        mismatch_resp = httpx.get(
            f"{live_api_url}/api/reports/{job_id}/download",
            params={"token": wrong_job_token},
            timeout=10.0,
        )
        assert mismatch_resp.status_code == 401
    finally:
        if pdf_path and pdf_path.exists():
            pdf_path.unlink(missing_ok=True)
