from sqlalchemy import text

from app.core.database import Base, engine
from app.models import entities  # noqa: F401  Ensure all tables are registered

TENANT_SCOPED_TABLES = [
    "warehouses",
    "products",
    "inventory_levels",
    "stock_movements",
    "report_jobs",
]


def init_schema_and_rls() -> None:
    """Create tables and enforce PostgreSQL Row-Level Security on tenant tables."""
    Base.metadata.create_all(bind=engine)

    with engine.begin() as conn:
        for table in TENANT_SCOPED_TABLES:
            policy_name = f"tenant_isolation_{table}"
            conn.execute(text(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;"))
            conn.execute(text(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY;"))
            conn.execute(
                text(f"DROP POLICY IF EXISTS {policy_name} ON {table};")
            )
            conn.execute(
                text(
                    f"""
                    CREATE POLICY {policy_name} ON {table}
                    USING (tenant_id = current_setting('app.current_tenant_id', true))
                    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
                    """
                )
            )
