from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentContext, get_current_context
from app.core.config import settings
from app.core.database import get_db, set_tenant_context
from app.core.security import (
    create_report_download_token,
    decode_report_download_token,
)
from app.models.entities import InventoryLevel, Product, ReportJob, Warehouse
from app.schemas.contracts import (
    GenerateReportRequest,
    ReportJobOut,
    StockSweepResponseOut,
)
from app.workers.tasks import generate_pdf_report_task, send_low_stock_digest_task

router = APIRouter(tags=["reports"])


def _serialize_report(
    job: ReportJob,
    wh_map: dict[str, str],
) -> ReportJobOut:
    file_url: str | None = None
    if job.status == "completed" and job.file_path:
        dl_token = create_report_download_token(
            job_id=job.id,
            tenant_id=job.tenant_id,
        )
        file_url = (
            f"{settings.PUBLIC_API_BASE_URL}/reports/{job.id}/download"
            f"?token={dl_token}"
        )

    wh_name = (
        wh_map.get(job.warehouse_id, "Warehouse")
        if job.warehouse_id
        else "All Warehouses"
    )

    return ReportJobOut(
        id=job.id,
        tenant_id=job.tenant_id,
        report_type=job.report_type,  # type: ignore[arg-type]
        warehouse_id=job.warehouse_id,
        warehouse_name=wh_name,
        status=job.status,  # type: ignore[arg-type]
        file_url=file_url,
        error_message=job.error_message,
        created_at=job.created_at,
        completed_at=job.completed_at,
    )


@router.get("/reports", response_model=list[ReportJobOut])
def list_reports(ctx: CurrentContext = Depends(get_current_context)):
    db = ctx.db
    wh_map = {w.id: w.name for w in db.scalars(select(Warehouse)).all()}
    jobs = db.scalars(
        select(ReportJob).order_by(ReportJob.created_at.desc()).limit(50)
    ).all()
    return [_serialize_report(j, wh_map) for j in jobs]


@router.post(
    "/reports/generate",
    response_model=ReportJobOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def generate_report(
    payload: GenerateReportRequest,
    background_tasks: BackgroundTasks,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db
    wh_map: dict[str, str] = {}

    if payload.warehouse_id:
        wh = db.scalar(select(Warehouse).where(Warehouse.id == payload.warehouse_id))
        if not wh:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected warehouse not found in active tenant.",
            )
        wh_map[wh.id] = wh.name

    job = ReportJob(
        tenant_id=ctx.tenant.id,
        report_type=payload.report_type,
        warehouse_id=payload.warehouse_id,
        status="pending",
    )
    db.add(job)
    db.commit()

    if settings.USE_CELERY:
        generate_pdf_report_task.delay(job.id, ctx.tenant.id)
    else:
        background_tasks.add_task(generate_pdf_report_task, job.id, ctx.tenant.id)
    return _serialize_report(job, wh_map)


@router.get("/reports/{job_id}/download")
def download_report_pdf(
    job_id: str,
    token: str = Query(..., min_length=10),
    db: Session = Depends(get_db),
):
    try:
        claims = decode_report_download_token(token)
        if claims.get("job_id") != job_id:
            raise ValueError("Mismatched job_id")
        tenant_id = str(claims["tenant_id"])
    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired report download link.",
        )

    set_tenant_context(db, tenant_id)
    job = db.scalar(select(ReportJob).where(ReportJob.id == job_id))
    if not job or job.status != "completed" or not job.file_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Completed PDF report not found.",
        )

    path = Path(job.file_path)
    if not path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report artifact missing from storage.",
        )

    filename = f"stockforge-{job.report_type}-{job.id}.pdf"
    return FileResponse(
        path=str(path),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )


@router.post("/alerts/sweep", response_model=StockSweepResponseOut)
def trigger_stock_sweep(
    background_tasks: BackgroundTasks,
    ctx: CurrentContext = Depends(get_current_context),
):
    db = ctx.db
    products = {p.id: p for p in db.scalars(select(Product)).all()}
    levels = db.scalars(select(InventoryLevel)).all()

    low_count = 0
    now = datetime.now(timezone.utc)
    for lvl in levels:
        prod = products.get(lvl.product_id)
        if prod and lvl.quantity <= prod.reorder_threshold:
            low_count += 1
            lvl.low_stock_notified_at = now
    db.commit()

    if low_count > 0:
        if settings.USE_CELERY:
            send_low_stock_digest_task.delay(ctx.tenant.id)
        else:
            background_tasks.add_task(send_low_stock_digest_task, ctx.tenant.id)

    return StockSweepResponseOut(
        low_stock_found=low_count,
        alert_email=ctx.tenant.alert_email,
    )
