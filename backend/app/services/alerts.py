import logging
import threading

from app.core.config import settings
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
        if settings.USE_CELERY:
            send_low_stock_alert_task.delay(
                tenant_id,
                product_id,
                warehouse_id,
                current_quantity,
            )
        else:
            threading.Thread(
                target=send_low_stock_alert_task,
                args=(tenant_id, product_id, warehouse_id, current_quantity),
                daemon=True,
            ).start()
    except Exception:
        logger.exception("Failed to dispatch low-stock alert")