from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentContext, get_current_context
from app.core.database import get_db, set_tenant_context
from app.core.security import create_access_token, hash_password, verify_password
from app.models.entities import Tenant, User, Warehouse
from app.schemas.contracts import (
    AuthSessionOut,
    LoginRequest,
    RegisterTenantRequest,
    TenantOut,
    UpdateAlertSettingsRequest,
    UserOut,
)

router = APIRouter(tags=["auth"])


def _build_session(user: User, tenant: Tenant, token: str | None = None) -> AuthSessionOut:
    access_token = token or create_access_token(
        user_id=user.id,
        tenant_id=tenant.id,
        email=user.email,
        role=user.role,
    )
    return AuthSessionOut(
        access_token=access_token,
        user=UserOut.model_validate(user),
        tenant=TenantOut.model_validate(tenant),
    )


@router.post("/auth/login", response_model=AuthSessionOut)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email_norm = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email_norm))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    tenant = db.scalar(select(Tenant).where(Tenant.id == user.tenant_id))
    if not tenant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tenant organization not found.",
        )

    return _build_session(user, tenant)


@router.post(
    "/auth/register-tenant",
    response_model=AuthSessionOut,
    status_code=status.HTTP_201_CREATED,
)
def register_tenant(payload: RegisterTenantRequest, db: Session = Depends(get_db)):
    email_norm = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email_norm)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    tenant = Tenant(
        name=payload.company_name.strip(),
        plan_tier="pro",
        alert_email=payload.alert_email.strip().lower(),
        daily_digest_enabled=True,
    )
    db.add(tenant)
    db.flush()

    user = User(
        tenant_id=tenant.id,
        full_name=payload.full_name.strip(),
        email=email_norm,
        password_hash=hash_password(payload.password),
        role="admin",
    )
    db.add(user)
    db.flush()

    # Bind tenant context before inserting into RLS-enforced warehouses table
    set_tenant_context(db, tenant.id)
    default_warehouse = Warehouse(
        tenant_id=tenant.id,
        name="Main Fulfillment Center",
        code="HQ-01",
        location="Primary Operations Site",
    )
    db.add(default_warehouse)
    db.commit()

    return _build_session(user, tenant)


@router.get("/auth/me", response_model=AuthSessionOut)
def get_me(ctx: CurrentContext = Depends(get_current_context)):
    return _build_session(ctx.user, ctx.tenant, token=ctx.token)


@router.patch("/tenants/alert-settings", response_model=TenantOut)
def update_alert_settings(
    payload: UpdateAlertSettingsRequest,
    ctx: CurrentContext = Depends(get_current_context),
):
    ctx.tenant.alert_email = payload.alert_email.strip().lower()
    ctx.tenant.daily_digest_enabled = payload.daily_digest_enabled
    ctx.db.commit()
    return TenantOut.model_validate(ctx.tenant)
