from email.message import EmailMessage
from html import escape
import smtplib

from app.core.config import settings


def send_email(
    *,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
) -> None:
    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    if not settings.SMTP_ENABLED or not settings.SMTP_HOST:
        return

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as smtp:
        if settings.SMTP_USE_TLS:
            smtp.starttls()
        if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        smtp.send_message(msg)


def send_single_low_stock_email(
    *,
    to_email: str,
    tenant_name: str,
    sku: str,
    product_name: str,
    warehouse_name: str,
    current_quantity: int,
    reorder_threshold: int,
) -> None:
    subject = f"[StockForge Alert] Low Stock: {sku} ({current_quantity} left)"
    text_body = (
        f"StockForge Low-Stock Alert for {tenant_name}\n\n"
        f"SKU: {sku}\n"
        f"Product: {product_name}\n"
        f"Warehouse: {warehouse_name}\n"
        f"Current Quantity: {current_quantity}\n"
        f"Reorder Threshold: {reorder_threshold}\n\n"
        f"Please restock this warehouse location."
    )
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#0f172a; color:#f8fafc; padding:24px; border-radius:10px; max-width:560px;">
      <div style="font-size:12px; letter-spacing:1px; color:#f59e0b; font-weight:700;">STOCKFORGE LOW-STOCK ALERT</div>
      <h2 style="margin:8px 0 4px; font-size:20px; color:#ffffff;">{escape(product_name)}</h2>
      <p style="margin:0 0 18px; font-size:13px; color:#94a3b8;">Tenant: {escape(tenant_name)}</p>
      <table style="width:100%; border-collapse:collapse; font-size:13px; background:#1e293b; border-radius:8px; overflow:hidden;">
        <tr><td style="padding:10px 14px; color:#94a3b8;">SKU</td><td style="padding:10px 14px; font-family:monospace; color:#10b981; font-weight:700;">{escape(sku)}</td></tr>
        <tr><td style="padding:10px 14px; color:#94a3b8;">Warehouse</td><td style="padding:10px 14px; color:#ffffff;">{escape(warehouse_name)}</td></tr>
        <tr><td style="padding:10px 14px; color:#94a3b8;">Current Stock</td><td style="padding:10px 14px; font-family:monospace; color:#f59e0b; font-weight:700;">{current_quantity} units</td></tr>
        <tr><td style="padding:10px 14px; color:#94a3b8;">Reorder Threshold</td><td style="padding:10px 14px; font-family:monospace; color:#cbd5e1;">{reorder_threshold} units</td></tr>
      </table>
    </div>
    """
    send_email(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


def send_low_stock_digest_email(
    *,
    to_email: str,
    tenant_name: str,
    items: list[dict[str, str | int]],
) -> None:
    subject = f"[StockForge Digest] {len(items)} Low-Stock Item(s) in {tenant_name}"
    text_lines = [f"StockForge Low-Stock Sweep for {tenant_name}", ""]
    rows_html = []

    for item in items:
        text_lines.append(
            f"- {item['sku']} | {item['product_name']} | {item['warehouse_name']} | "
            f"{item['quantity']} / {item['threshold']}"
        )
        rows_html.append(
            f"""
            <tr style="border-top:1px solid #334155;">
              <td style="padding:8px 10px; font-family:monospace; color:#10b981;">{escape(str(item['sku']))}</td>
              <td style="padding:8px 10px; color:#f8fafc;">{escape(str(item['product_name']))}</td>
              <td style="padding:8px 10px; color:#cbd5e1;">{escape(str(item['warehouse_name']))}</td>
              <td style="padding:8px 10px; font-family:monospace; color:#f59e0b; font-weight:700;">{item['quantity']} / {item['threshold']}</td>
            </tr>
            """
        )

    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#0f172a; color:#f8fafc; padding:24px; border-radius:10px; max-width:680px;">
      <div style="font-size:12px; letter-spacing:1px; color:#10b981; font-weight:700;">STOCKFORGE AUTOMATED SWEEP</div>
      <h2 style="margin:8px 0 6px; font-size:20px; color:#ffffff;">Low-Stock Digest - {escape(tenant_name)}</h2>
      <p style="margin:0 0 18px; font-size:13px; color:#94a3b8;">{len(items)} SKU warehouse level(s) are currently at or below configured reorder thresholds.</p>
      <table style="width:100%; border-collapse:collapse; font-size:12px; background:#1e293b; border-radius:8px; overflow:hidden;">
        <thead>
          <tr style="text-align:left; color:#94a3b8; background:#0b1220;">
            <th style="padding:8px 10px;">SKU</th>
            <th style="padding:8px 10px;">Product</th>
            <th style="padding:8px 10px;">Warehouse</th>
            <th style="padding:8px 10px;">Qty / Min</th>
          </tr>
        </thead>
        <tbody>{''.join(rows_html)}</tbody>
      </table>
    </div>
    """
    send_email(
        to_email=to_email,
        subject=subject,
        text_body="\n".join(text_lines),
        html_body=html_body,
    )
