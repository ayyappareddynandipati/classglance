from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..api import deps
from ..core.database import get_db
from ..models.models import AuditLog, User

router = APIRouter()


def _parse_audit_date(date_str: Optional[str], end_of_day: bool = False) -> Optional[datetime]:
    if not date_str:
        return None
    try:
        parsed = datetime.strptime(date_str.strip(), "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD.") from None
    if end_of_day:
        return parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
    return parsed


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
    start_dt = _parse_audit_date(start_date, end_of_day=False)
    end_dt = _parse_audit_date(end_date, end_of_day=True)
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
