from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..api import deps
from ..core.database import get_db
from ..models.models import AuditLog, User
from ..services.form_checks import date_range

router = APIRouter()


@router.get("/")
def list_audit_logs(
    action: Optional[str] = None,
    actor: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    query = db.query(AuditLog)
    if current_admin.is_demo:
        query = query.filter(AuditLog.actor_username.in_(select(User.username).where(User.is_demo == 1)))
    if action and action.strip():
        query = query.filter(AuditLog.action == action.strip())
    if actor and actor.strip():
        query = query.filter(AuditLog.actor_username.ilike(f"%{actor.strip()}%"))
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                AuditLog.actor_username.ilike(term),
                AuditLog.target.ilike(term),
                AuditLog.details.ilike(term),
            )
        )
    start_dt, end_dt = date_range(start_date, end_date)
    if start_dt:
        query = query.filter(AuditLog.created_at >= start_dt)
    if end_dt:
        query = query.filter(AuditLog.created_at <= end_dt)

    rows = query.order_by(AuditLog.id.desc()).limit(min(limit, 500)).all()
    return [
        {
            "id": row.id,
            "actor_username": row.actor_username,
            "action": row.action,
            "target": row.target,
            "details": row.details,
            "created_at": row.created_at,
        }
        for row in rows
    ]
