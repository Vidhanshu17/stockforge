import logging

from app.workers.tasks import send_low_stock_alert_task

logger = logging.getLogger(__name__)


def enqueue_low_stock_alert(
    *,
    tenant_id: str,
    product_id: str,
    warehouse_id: str,
    current_quantity: int,
) -> None:
    try:
        send_low_stock_alert_task.delay(
            tenant_id,
            product_id,
            warehouse_id,
            current_quantity,
        )
    except Exception:
        logger.exception("Failed to dispatch low-stock alert to Celery")
