"""Helper for recording admin and staff audit events."""

from typing import Optional

from sqlalchemy.orm import Session

from ..models.models import AuditLog


def record_audit(
    db: Session,
    actor_username: str,
    action: str,
    target: str,
    details: Optional[str] = None,
) -> None:
    db.add(
        AuditLog(
            actor_username=actor_username,
            action=action,
            target=target,
            details=details,
        )
    )
    db.commit()
