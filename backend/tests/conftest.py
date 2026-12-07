from collections.abc import Callable, Generator
from dataclasses import dataclass
import socket
import threading
import time
from unittest.mock import MagicMock, patch
import uuid

import httpx
import pytest
from sqlalchemy import delete
import uvicorn

from app.core.database import SessionLocal, set_tenant_context
from app.core.rls import init_schema_and_rls
from app.main import app
from app.models.entities import (
    InventoryLevel,
    Product,
    ReportJob,
    StockMovement,
    Tenant,
    User,
    Warehouse,
)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@dataclass
class TenantContext:
    tenant_id: str
    email: str
    token: str
    default_warehouse_id: str

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}


@pytest.fixture(scope="session", autouse=True)
def _bootstrap_schema_and_rls() -> None:
    init_schema_and_rls()


@pytest.fixture(scope="session")
def live_api_url() -> Generator[str, None, None]:
    """Run the FastAPI app on a real multi-threaded Uvicorn server for concurrency tests."""
    port = _find_free_port()
    config = uvicorn.Config(
        app,
        host="127.0.0.1",
        port=port,
        log_level="warning",
        lifespan="off",
    )
    server = uvicorn.Server(config)
    server.install_signal_handlers = lambda: None  # type: ignore[method-assign]

    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    base_url = f"http://127.0.0.1:{port}"
    deadline = time.time() + 10.0
    while time.time() < deadline:
        try:
            resp = httpx.get(f"{base_url}/api/health", timeout=1.0)
            if resp.status_code == 200:
                break
        except httpx.HTTPError:
            time.sleep(0.1)
    else:
        raise RuntimeError("Live test Uvicorn server did not become ready in time")

    yield base_url

    server.should_exit = True
    thread.join(timeout=5.0)


@pytest.fixture()
def mock_celery_alerts() -> Generator[MagicMock, None, None]:
    """Intercept Celery alert dispatch so tests verify deduplication without sending SMTP."""
    with patch("app.services.alerts.send_low_stock_alert_task.delay") as mock_delay:
        yield mock_delay


@pytest.fixture()
def tenant_factory(
    live_api_url: str,
) -> Generator[Callable[[str], TenantContext], None, None]:
    created_tenant_ids: list[str] = []

    def _create(label: str) -> TenantContext:
        suffix = uuid.uuid4().hex[:8]
        email = f"{label.lower()}_{suffix}@test-tenant.io"
        resp = httpx.post(
            f"{live_api_url}/api/auth/register-tenant",
            json={
                "company_name": f"{label} Corp {suffix}",
                "full_name": f"{label} Admin",
                "email": email,
                "password": "TestPassword123!",
                "alert_email": f"alerts_{suffix}@test-tenant.io",
            },
            timeout=10.0,
        )
        assert resp.status_code == 201, resp.text
        data = resp.json()
        tenant_id = data["tenant"]["id"]
        token = data["access_token"]
        created_tenant_ids.append(tenant_id)

        wh_resp = httpx.get(
            f"{live_api_url}/api/warehouses",
            headers={"Authorization": f"Bearer {token}"},
            timeout=10.0,
        )
        assert wh_resp.status_code == 200, wh_resp.text
        default_wh_id = wh_resp.json()[0]["id"]

        return TenantContext(
            tenant_id=tenant_id,
            email=email,
            token=token,
            default_warehouse_id=default_wh_id,
        )

    yield _create

    # Clean up test-created tenants cleanly without touching seeded demo tenants
    for tid in created_tenant_ids:
        with SessionLocal() as db:
            set_tenant_context(db, tid)
            db.execute(delete(ReportJob).where(ReportJob.tenant_id == tid))
            db.execute(delete(StockMovement).where(StockMovement.tenant_id == tid))
            db.execute(delete(InventoryLevel).where(InventoryLevel.tenant_id == tid))
            db.execute(delete(Product).where(Product.tenant_id == tid))
            db.execute(delete(Warehouse).where(Warehouse.tenant_id == tid))
            db.execute(delete(User).where(User.tenant_id == tid))
            db.execute(delete(Tenant).where(Tenant.id == tid))
            db.commit()
