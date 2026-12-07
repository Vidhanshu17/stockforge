from datetime import datetime, timezone
from html import escape
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session
from weasyprint import HTML

from app.core.config import settings
from app.models.entities import (
    InventoryLevel,
    Product,
    ReportJob,
    StockMovement,
    Tenant,
    Warehouse,
)


def _wrap_pdf_html(*, title: str, subtitle: str, tenant_name: str, body_html: str) -> str:
    generated = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return f"""
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <style>
        @page {{ size: A4; margin: 16mm 14mm; }}
        body {{
          font-family: DejaVu Sans, sans-serif;
          color: #0f172a;
          font-size: 10.5px;
          line-height: 1.45;
          margin: 0;
        }}
        .header {{
          background: #0f172a;
          color: #f8fafc;
          padding: 18px 20px;
          border-radius: 8px;
          border-bottom: 4px solid #10b981;
          margin-bottom: 18px;
        }}
        .brand {{
          font-size: 9px;
          letter-spacing: 1.4px;
          text-transform: uppercase;
          color: #10b981;
          font-weight: 700;
        }}
        h1 {{
          margin: 4px 0 6px;
          font-size: 18px;
          color: #ffffff;
        }}
        .meta {{
          font-size: 9.5px;
          color: #cbd5e1;
        }}
        .kpi-row {{
          display: flex;
          gap: 10px;
          margin-bottom: 16px;
        }}
        .kpi {{
          flex: 1;
          border: 1px solid #e2e8f0;
          background: #f8fafc;
          border-radius: 6px;
          padding: 10px 12px;
        }}
        .kpi-label {{
          font-size: 8.5px;
          text-transform: uppercase;
          color: #64748b;
        }}
        .kpi-val {{
          font-size: 15px;
          font-weight: 700;
          color: #0f172a;
          margin-top: 2px;
        }}
        table {{
          width: 100%;
          border-collapse: collapse;
          margin-top: 8px;
        }}
        th {{
          background: #f1f5f9;
          color: #334155;
          text-align: left;
          padding: 7px 8px;
          font-size: 9px;
          text-transform: uppercase;
          border-bottom: 2px solid #cbd5e1;
        }}
        td {{
          padding: 7px 8px;
          border-bottom: 1px solid #e2e8f0;
          vertical-align: top;
        }}
        .mono {{ font-family: DejaVu Sans Mono, monospace; }}
        .right {{ text-align: right; }}
        .badge-low {{
          display: inline-block;
          background: #fef3c7;
          color: #b45309;
          padding: 2px 6px;
          border-radius: 4px;
          font-weight: 700;
          font-size: 8.5px;
        }}
        .badge-ok {{
          display: inline-block;
          background: #d1fae5;
          color: #047857;
          padding: 2px 6px;
          border-radius: 4px;
          font-weight: 700;
          font-size: 8.5px;
        }}
        .footer {{
          margin-top: 20px;
          padding-top: 8px;
          border-top: 1px solid #e2e8f0;
          font-size: 8.5px;
          color: #64748b;
          text-align: center;
        }}
      </style>
    </head>
    <body>
      <div class="header">
        <div class="brand">StockForge Multi-Tenant Warehouse OS</div>
        <h1>{escape(title)}</h1>
        <div class="meta">Tenant: {escape(tenant_name)} &nbsp;|&nbsp; Scope: {escape(subtitle)} &nbsp;|&nbsp; Generated: {generated}</div>
      </div>
      {body_html}
      <div class="footer">Generated asynchronously via StockForge Celery + WeasyPrint Engine</div>
    </body>
    </html>
    """


def render_report_pdf(db: Session, *, tenant: Tenant, job: ReportJob) -> str:
    warehouses = {w.id: w for w in db.scalars(select(Warehouse)).all()}
    products = {p.id: p for p in db.scalars(select(Product).order_by(Product.sku.asc())).all()}

    level_stmt = select(InventoryLevel)
    if job.warehouse_id:
        level_stmt = level_stmt.where(InventoryLevel.warehouse_id == job.warehouse_id)
    levels = db.scalars(level_stmt).all()

    scope_label = (
        f"[{warehouses[job.warehouse_id].code}] {warehouses[job.warehouse_id].name}"
        if job.warehouse_id and job.warehouse_id in warehouses
        else "All Tenant Warehouses"
    )

    if job.report_type == "stock_valuation":
        qty_by_prod: dict[str, int] = {}
        for lvl in levels:
            qty_by_prod[lvl.product_id] = qty_by_prod.get(lvl.product_id, 0) + lvl.quantity

        rows = []
        total_units = 0
        total_val = 0.0
        for p in products.values():
            qty = qty_by_prod.get(p.id, 0)
            val = qty * float(p.unit_cost)
            total_units += qty
            total_val += val
            rows.append(
                f"""
                <tr>
                  <td class="mono"><strong>{escape(p.sku)}</strong></td>
                  <td>{escape(p.name)}</td>
                  <td>{escape(p.category)}</td>
                  <td class="mono right">{qty}</td>
                  <td class="mono right">${p.unit_cost:,.2f}</td>
                  <td class="mono right"><strong>${val:,.2f}</strong></td>
                </tr>
                """
            )

        body = f"""
        <div class="kpi-row">
          <div class="kpi"><div class="kpi-label">Active SKUs</div><div class="kpi-val mono">{len(products)}</div></div>
          <div class="kpi"><div class="kpi-label">Total Units</div><div class="kpi-val mono">{total_units:,}</div></div>
          <div class="kpi"><div class="kpi-label">Total Valuation</div><div class="kpi-val mono">${total_val:,.2f}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>SKU</th><th>Product</th><th>Category</th>
              <th class="right">Qty</th><th class="right">Unit Cost</th><th class="right">Valuation</th>
            </tr>
          </thead>
          <tbody>{''.join(rows) or '<tr><td colspan="6">No products found.</td></tr>'}</tbody>
        </table>
        """
        html = _wrap_pdf_html(
            title="Inventory Stock Valuation Report",
            subtitle=scope_label,
            tenant_name=tenant.name,
            body_html=body,
        )

    elif job.report_type == "low_stock_reorder":
        rows = []
        total_reorder_cost = 0.0
        for lvl in levels:
            p = products.get(lvl.product_id)
            wh = warehouses.get(lvl.warehouse_id)
            if not p or not wh:
                continue
            if lvl.quantity <= p.reorder_threshold:
                suggested = max(p.reorder_threshold * 2 - lvl.quantity, 10)
                est_cost = suggested * float(p.unit_cost)
                total_reorder_cost += est_cost
                rows.append(
                    f"""
                    <tr>
                      <td class="mono"><strong>{escape(p.sku)}</strong></td>
                      <td>{escape(p.name)}</td>
                      <td>{escape(wh.name)}</td>
                      <td class="mono right"><span class="badge-low">{lvl.quantity} / {p.reorder_threshold}</span></td>
                      <td class="mono right">+{suggested}</td>
                      <td class="mono right">${est_cost:,.2f}</td>
                    </tr>
                    """
                )

        body = f"""
        <div class="kpi-row">
          <div class="kpi"><div class="kpi-label">Low-Stock Breaches</div><div class="kpi-val mono">{len(rows)}</div></div>
          <div class="kpi"><div class="kpi-label">Estimated Replenishment Cost</div><div class="kpi-val mono">${total_reorder_cost:,.2f}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>SKU</th><th>Product</th><th>Warehouse</th>
              <th class="right">On-Hand / Min</th><th class="right">Suggested Order</th><th class="right">Est. Cost</th>
            </tr>
          </thead>
          <tbody>{''.join(rows) or '<tr><td colspan="6"><span class="badge-ok">All SKU warehouse levels are healthy above threshold.</span></td></tr>'}</tbody>
        </table>
        """
        html = _wrap_pdf_html(
            title="Low-Stock Reorder Sheet",
            subtitle=scope_label,
            tenant_name=tenant.name,
            body_html=body,
        )

    else:
        mv_stmt = select(StockMovement).order_by(StockMovement.created_at.desc()).limit(100)
        if job.warehouse_id:
            mv_stmt = mv_stmt.where(StockMovement.warehouse_id == job.warehouse_id)
        moves = db.scalars(mv_stmt).all()

        rows = []
        for m in moves:
            p = products.get(m.product_id)
            wh = warehouses.get(m.warehouse_id)
            ts = m.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M")
            delta_str = f"+{m.delta}" if m.delta > 0 else str(m.delta)
            rows.append(
                f"""
                <tr>
                  <td class="mono">{ts}</td>
                  <td class="mono"><strong>{escape(m.movement_type)}</strong></td>
                  <td class="mono">{escape(p.sku if p else 'N/A')}</td>
                  <td>{escape(wh.name if wh else 'Unknown')}</td>
                  <td class="mono right">{delta_str}</td>
                  <td>{escape(m.note or '-')}</td>
                </tr>
                """
            )

        body = f"""
        <div class="kpi-row">
          <div class="kpi"><div class="kpi-label">Movements Included</div><div class="kpi-val mono">{len(moves)}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>UTC Timestamp</th><th>Type</th><th>SKU</th>
              <th>Warehouse</th><th class="right">Delta</th><th>Note</th>
            </tr>
          </thead>
          <tbody>{''.join(rows) or '<tr><td colspan="6">No movements logged yet.</td></tr>'}</tbody>
        </table>
        """
        html = _wrap_pdf_html(
            title="Movement Audit Ledger Summary",
            subtitle=scope_label,
            tenant_name=tenant.name,
            body_html=body,
        )

    out_dir = Path(settings.REPORTS_DIR)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{tenant.id}_{job.id}.pdf"
    HTML(string=html).write_pdf(str(out_path))
    return str(out_path)
