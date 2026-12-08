# StockForge — Multi-Tenant Warehouse & Inventory Management OS

[![StockForge CI](https://github.com/Vidhanshu17/stockforge/actions/workflows/ci.yml/badge.svg)](https://github.com/Vidhanshu17/stockforge/actions/workflows/ci.yml)

StockForge is a full-stack, multi-tenant B2B warehouse management system engineered for strict tenant isolation, concurrency-safe barcode operations, immutable audit logging, and asynchronous PDF/email workflows.

---

## Key Engineering Highlights

* **Database-Enforced Multi-Tenancy (PostgreSQL 16 RLS):** Runs on a dedicated `NOSUPERUSER NOBYPASSRLS` PostgreSQL role (`stockforge_app`) with `ENABLE` and `FORCE ROW LEVEL SECURITY` across all operational tables (`warehouses`, `products`, `inventory_levels`, `stock_movements`, `report_jobs`). Every authenticated request binds `set_config('app.current_tenant_id', ..., true)` inside the active transaction—queries without a tenant context return zero rows.
* **Concurrency-Safe Barcode Scanning (`SELECT FOR UPDATE`):** Live webcam (`html5-qrcode`) and USB keyboard-wedge barcode scans acquire PostgreSQL row-level locks on `(warehouse_id, product_id)` and enforce both a DB-level `quantity >= 0` check constraint and `409 Conflict` rejections to prevent overselling and negative stock.
* **Deadlock-Free Atomic Transfers:** Inter-warehouse stock transfers lock source and destination rows in deterministic sorted `warehouse_id` order within a single transaction and emit paired `TRANSFER` audit ledger entries.
* **Asynchronous PDF Engine & Signed Downloads:** Stock valuation, low-stock reorder, and audit summary PDFs are rendered asynchronously on a Celery worker using WeasyPrint and served via short-lived, tenant-scoped signed JWT download tokens.
* **Automated Low-Stock Alerting:** Crossing a SKU reorder threshold triggers real-time HTML alert emails via Celery + SMTP (captured locally in Mailpit), alongside scheduled daily digests via Celery Beat and on-demand tenant sweeps.

---

## Architecture Overview

```text
React + Vite + TanStack Query (localhost:5173)
        |  JWT Bearer Auth
        v
FastAPI + SQLAlchemy 2.0 (localhost:8000)
   |  set_config('app.current_tenant_id', ..., true)
   +---> PostgreSQL 16 (FORCE ROW LEVEL SECURITY)
   |
   +---> Redis 7 Broker ---> Celery Worker (WeasyPrint PDF + SMTP Alerts)
                         +-> Celery Beat   (Scheduled Daily Low-Stock Digests)
                                  |
                                  v
                           Mailpit SMTP / Web UI (localhost:8025)
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, TanStack Table v8, Recharts, `html5-qrcode`, Zod, Lucide, Sonner |
| **Backend API** | Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic v2, PyJWT, bcrypt, Uvicorn |
| **Database** | PostgreSQL 16 (Row-Level Security, row locks, composite tenant unique constraints) |
| **Async & Messaging** | Celery 5, Celery Beat, Redis 7, WeasyPrint (PDF), Mailpit (local SMTP inbox) |
| **Infrastructure** | Docker Compose (6 containerized services) |

---

## Quick Start (Local Docker Stack)

### 1. Configure Environment Files
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 2. Boot Backend Services & Seed Demo Tenants
```bash
docker compose up -d --build
docker compose exec api python -m app.seed
```
The seed script creates two isolated tenants (**Apex Logistics Inc.** and **Nova Retail Group**) and runs an automated PostgreSQL RLS isolation self-test (`no-context: 0 | ten_apex: 8 | ten_nova: 4`).

### 3. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## Local Endpoints & Demo Accounts

| Service | URL |
| :--- | :--- |
| **Web Application** | `http://localhost:5173` |
| **FastAPI OpenAPI Docs** | `http://localhost:8000/docs` |
| **Mailpit Email Inbox** | `http://localhost:8025` |

**Seeded Demo Tenants (Verify Multi-Tenant Isolation):**
* **Apex Logistics Inc.** — `admin@apexlogistics.io` / `password123` (3 warehouses, 8 SKUs)
* **Nova Retail Group** — `admin@novaretail.io` / `password123` (2 warehouses, 4 SKUs)

---

## Core API Endpoints

* `POST /api/auth/login` | `POST /api/auth/register-tenant` | `GET /api/auth/me`
* `GET /api/analytics/dashboard` — KPIs, 14-day movement velocity, warehouse valuation breakdown, watchlist
* `GET /api/warehouses` | `POST /api/warehouses`
* `GET /api/products` | `POST /api/products` | `PATCH /api/products/{id}` | `GET /api/products/barcode/{code}`
* `POST /api/inventory/scan` | `POST /api/inventory/transfer` | `GET /api/inventory/movements`
* `GET /api/reports` | `POST /api/reports/generate` | `GET /api/reports/{id}/download`
* `PATCH /api/tenants/alert-settings` | `POST /api/alerts/sweep`
