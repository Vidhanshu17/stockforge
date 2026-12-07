from concurrent.futures import ThreadPoolExecutor
import threading
from typing import Callable
from unittest.mock import MagicMock

import httpx

from tests.conftest import TenantContext


def test_concurrent_outbound_scans_prevent_negative_stock_and_deduplicate_alerts(
    live_api_url: str,
    tenant_factory: Callable[[str], TenantContext],
    mock_celery_alerts: MagicMock,
) -> None:
    tenant = tenant_factory("RaceTest")

    # Start with 6 units on hand and threshold of 3
    prod_resp = httpx.post(
        f"{live_api_url}/api/products",
        headers=tenant.headers,
        json={
            "sku": "CON-SCN-006",
            "barcode": "8800112233006",
            "name": "High-Contention SKU",
            "category": "Electronics",
            "unit_cost": 99.0,
            "reorder_threshold": 3,
            "initial_warehouse_id": tenant.default_warehouse_id,
            "initial_quantity": 6,
        },
        timeout=10.0,
    )
    assert prod_resp.status_code == 201
    barcode = prod_resp.json()["barcode"]

    # Synchronize 10 parallel threads to fire OUT -1 at the exact same instant
    total_threads = 10
    barrier = threading.Barrier(total_threads)

    def _fire_scan(_idx: int) -> int:
        with httpx.Client(timeout=15.0) as client:
            barrier.wait(timeout=10.0)
            r = client.post(
                f"{live_api_url}/api/inventory/scan",
                headers=tenant.headers,
                json={
                    "barcode": barcode,
                    "warehouse_id": tenant.default_warehouse_id,
                    "action": "OUT",
                    "quantity": 1,
                    "note": "Parallel concurrency stress scan",
                },
            )
            return r.status_code

    with ThreadPoolExecutor(max_workers=total_threads) as pool:
        statuses = list(pool.map(_fire_scan, range(total_threads)))

    assert statuses.count(200) == 6, f"Expected 6 successes, got statuses={statuses}"
    assert statuses.count(409) == 4, f"Expected 4 409 Conflicts, got statuses={statuses}"

    # Verify stock stopped cleanly at 0 (never negative)
    final_prod = httpx.get(
        f"{live_api_url}/api/products/barcode/{barcode}",
        headers=tenant.headers,
        timeout=10.0,
    ).json()
    assert final_prod["total_quantity"] == 0

    # Audit ledger must have exactly 6 OUT movements
    movements = httpx.get(
        f"{live_api_url}/api/inventory/movements",
        headers=tenant.headers,
        timeout=10.0,
    ).json()
    out_moves = [m for m in movements if m["movement_type"] == "OUT"]
    assert len(out_moves) == 6

    # Low-stock alert must have fired exactly ONCE when crossing <= 3
    assert mock_celery_alerts.call_count == 1


def test_bidirectional_concurrent_transfers_are_deadlock_free_and_conserve_stock(
    live_api_url: str,
    tenant_factory: Callable[[str], TenantContext],
    mock_celery_alerts: MagicMock,
) -> None:
    tenant = tenant_factory("DeadlockTest")
    wh_a = tenant.default_warehouse_id

    wh_b_resp = httpx.post(
        f"{live_api_url}/api/warehouses",
        headers=tenant.headers,
        json={
            "name": "Secondary Hub",
            "code": "SEC-02",
            "location": "Bengaluru, KA",
        },
        timeout=10.0,
    )
    assert wh_b_resp.status_code == 201
    wh_b = wh_b_resp.json()["id"]

    # Seed 50 units in wh_a and 50 units in wh_b (total = 100)
    prod_resp = httpx.post(
        f"{live_api_url}/api/products",
        headers=tenant.headers,
        json={
            "sku": "DLK-TRF-100",
            "barcode": "8800999000100",
            "name": "Deadlock Stress Item",
            "category": "Logistics",
            "unit_cost": 25.0,
            "reorder_threshold": 5,
            "initial_warehouse_id": wh_a,
            "initial_quantity": 50,
        },
        timeout=10.0,
    )
    assert prod_resp.status_code == 201
    product_id = prod_resp.json()["id"]
    barcode = prod_resp.json()["barcode"]

    seed_b = httpx.post(
        f"{live_api_url}/api/inventory/scan",
        headers=tenant.headers,
        json={
            "barcode": barcode,
            "warehouse_id": wh_b,
            "action": "IN",
            "quantity": 50,
            "note": "Seed second warehouse",
        },
        timeout=10.0,
    )
    assert seed_b.status_code == 200

    # Launch 12 simultaneous opposing transfers (6 A->B, 6 B->A) of 2 units each
    directions = [(wh_a, wh_b) if i % 2 == 0 else (wh_b, wh_a) for i in range(12)]
    barrier = threading.Barrier(len(directions))

    def _run_transfer(pair: tuple[str, str]) -> int:
        src, dst = pair
        with httpx.Client(timeout=15.0) as client:
            barrier.wait(timeout=10.0)
            r = client.post(
                f"{live_api_url}/api/inventory/transfer",
                headers=tenant.headers,
                json={
                    "product_id": product_id,
                    "from_warehouse_id": src,
                    "to_warehouse_id": dst,
                    "quantity": 2,
                    "note": "Bidirectional concurrency transfer",
                },
            )
            return r.status_code

    with ThreadPoolExecutor(max_workers=len(directions)) as pool:
        statuses = list(pool.map(_run_transfer, directions))

    # Deterministic sorted FOR UPDATE locking must prevent any Postgres deadlock (500)
    assert statuses == [200] * 12, f"Unexpected transfer statuses: {statuses}"

    final_prod = httpx.get(
        f"{live_api_url}/api/products/barcode/{barcode}",
        headers=tenant.headers,
        timeout=10.0,
    ).json()
    qty_by_wh = {lvl["warehouse_id"]: lvl["quantity"] for lvl in final_prod["levels"]}
    assert qty_by_wh[wh_a] == 50
    assert qty_by_wh[wh_b] == 50
    assert final_prod["total_quantity"] == 100

    # 12 atomic transfers must produce 24 paired TRANSFER ledger entries summing to 0
    movements = httpx.get(
        f"{live_api_url}/api/inventory/movements",
        headers=tenant.headers,
        timeout=10.0,
    ).json()
    transfer_moves = [m for m in movements if m["movement_type"] == "TRANSFER"]
    assert len(transfer_moves) == 24
    assert sum(m["delta"] for m in transfer_moves) == 0


def test_transfer_validation_guards(
    live_api_url: str,
    tenant_factory: Callable[[str], TenantContext],
) -> None:
    tenant = tenant_factory("GuardTest")
    wh_a = tenant.default_warehouse_id
    wh_b = httpx.post(
        f"{live_api_url}/api/warehouses",
        headers=tenant.headers,
        json={"name": "East Annex", "code": "EST-02", "location": "Mumbai, MH"},
        timeout=10.0,
    ).json()["id"]

    prod = httpx.post(
        f"{live_api_url}/api/products",
        headers=tenant.headers,
        json={
            "sku": "GRD-001",
            "barcode": "8800555444001",
            "name": "Guarded Part",
            "category": "Parts",
            "unit_cost": 15.0,
            "reorder_threshold": 2,
            "initial_warehouse_id": wh_a,
            "initial_quantity": 5,
        },
        timeout=10.0,
    ).json()

    # Same warehouse transfer -> 400
    same_wh = httpx.post(
        f"{live_api_url}/api/inventory/transfer",
        headers=tenant.headers,
        json={
            "product_id": prod["id"],
            "from_warehouse_id": wh_a,
            "to_warehouse_id": wh_a,
            "quantity": 1,
        },
        timeout=10.0,
    )
    assert same_wh.status_code == 400

    # Exceeding source stock -> 409 Conflict
    over_stock = httpx.post(
        f"{live_api_url}/api/inventory/transfer",
        headers=tenant.headers,
        json={
            "product_id": prod["id"],
            "from_warehouse_id": wh_a,
            "to_warehouse_id": wh_b,
            "quantity": 99,
        },
        timeout=10.0,
    )
    assert over_stock.status_code == 409
