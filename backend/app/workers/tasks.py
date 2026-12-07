from datetime import datetime, timezone
import logging

from sqlalchemy import select

from app.core.database import SessionLocal, set_tenant_context
from app.models.entities import InventoryLevel, Product, ReportJob, Tenant, Warehouse
from app.services.email_service import (
    send_low_stock_digest_email,
    send_single_low_stock_email,
)
from app.services.pdf_generator import render_report_pdf
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(name="app.workers.tasks.generate_pdf_report_task")
def generate_pdf_report_task(job_id: str, tenant_id: str) -> str:
    with SessionLocal() as db:
        tenant = db.scalar(select(Tenant).where(Tenant.id == tenant_id))
        if not tenant:
            return f"tenant-not-found:{tenant_id}"

        set_tenant_context(db, tenant_id)
        job = db.scalar(select(ReportJob).where(ReportJob.id == job_id))
        if not job:
            return f"job-not-found:{job_id}"

        job.status = "processing"
        job.error_message = None
        db.commit()

        try:
            # Re-bind transaction-local RLS context after commit
            set_tenant_context(db, tenant_id)
            job = db.scalar(select(ReportJob).where(ReportJob.id == job_id))
            assert job is not None

            file_path = render_report_pdf(db, tenant=tenant, job=job)
            job.status = "completed"
            job.file_path = file_path
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
            logger.info("[worker] Completed PDF report %s -> %s", job_id, file_path)
            return file_path
        except Exception as exc:
            db.rollback()
            set_tenant_context(db, tenant_id)
            failed_job = db.scalar(select(ReportJob).where(ReportJob.id == job_id))
            if failed_job:
                failed_job.status = "failed"
                failed_job.error_message = str(exc)[:500]
                db.commit()
            logger.exception("[worker] Failed PDF report %s", job_id)
            raise


@celery_app.task(name="app.workers.tasks.send_low_stock_alert_task")
def send_low_stock_alert_task(
    tenant_id: str,
    product_id: str,
    warehouse_id: str,
    current_quantity: int,
) -> str:
    with SessionLocal() as db:
        tenant = db.scalar(select(Tenant).where(Tenant.id == tenant_id))
        if not tenant:
            return "tenant-missing"

        set_tenant_context(db, tenant_id)
        product = db.scalar(select(Product).where(Product.id == product_id))
        warehouse = db.scalar(select(Warehouse).where(Warehouse.id == warehouse_id))
        if not product or not warehouse:
            return "entity-missing"

        send_single_low_stock_email(
            to_email=tenant.alert_email,
            tenant_name=tenant.name,
            sku=product.sku,
            product_name=product.name,
            warehouse_name=warehouse.name,
            current_quantity=current_quantity,
            reorder_threshold=product.reorder_threshold,
        )
        logger.info(
            "[worker] Sent low-stock alert for %s to %s",
            product.sku,
            tenant.alert_email,
        )
        return "sent"


@celery_app.task(name="app.workers.tasks.send_low_stock_digest_task")
def send_low_stock_digest_task(tenant_id: str) -> int:
    with SessionLocal() as db:
        tenant = db.scalar(select(Tenant).where(Tenant.id == tenant_id))
        if not tenant:
            return 0

        set_tenant_context(db, tenant_id)
        products = {p.id: p for p in db.scalars(select(Product)).all()}
        warehouses = {w.id: w for w in db.scalars(select(Warehouse)).all()}
        levels = db.scalars(select(InventoryLevel)).all()

        breached: list[dict[str, str | int]] = []
        now = datetime.now(timezone.utc)
        for lvl in levels:
            p = products.get(lvl.product_id)
            wh = warehouses.get(lvl.warehouse_id)
            if not p or not wh:
                continue
            if lvl.quantity <= p.reorder_threshold:
                lvl.low_stock_notified_at = now
                breached.append(
                    {
                        "sku": p.sku,
                        "product_name": p.name,
                        "warehouse_name": wh.name,
                        "quantity": lvl.quantity,
                        "threshold": p.reorder_threshold,
                    }
                )
        db.commit()

        if breached:
            send_low_stock_digest_email(
                to_email=tenant.alert_email,
                tenant_name=tenant.name,
                items=breached,
            )
            logger.info(
                "[worker] Sent digest (%d items) to %s",
                len(breached),
                tenant.alert_email,
            )
        return len(breached)


@celery_app.task(name="app.workers.tasks.run_daily_low_stock_digests")
def run_daily_low_stock_digests() -> int:
    with SessionLocal() as db:
        tenants = db.scalars(
            select(Tenant).where(Tenant.daily_digest_enabled.is_(True))
        ).all()
    for t in tenants:
        send_low_stock_digest_task.delay(t.id)
    return len(tenants)
