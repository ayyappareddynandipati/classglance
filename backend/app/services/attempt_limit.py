"""Counts tries at something guessable (a password, a one-time code) in the database.

The count lives in the database because a hosted backend can restart, or run as several
copies that share no memory.
"""

import hashlib
from datetime import timedelta

from fastapi import Request
from sqlalchemy import case
from sqlalchemy.orm import Session

from app.core.database import dialect_insert
from app.models.models import AuthAttempt, now_ist


def client_ip(request: Request) -> str:
    """The visitor's address. Behind a host's proxy it is the last one in X-Forwarded-For:
    the proxy adds that one, while anything before it can be made up by the visitor."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def _key(*parts) -> str:
    # Hashed, so the table holds no usernames or network addresses.
    return hashlib.sha256("|".join(str(part) for part in parts).encode("utf-8")).hexdigest()


def over_limit(db: Session, *parts, limit: int, window: timedelta) -> bool:
    """Count one try and say whether it is past the limit for this window.

    Call it before checking the guess. The database adds and reads the count in one step,
    so many guesses sent at the same moment cannot slip past the limit.
    """
    now = now_ist()
    expired = AuthAttempt.expires_at <= now
    statement = (
        dialect_insert(db, AuthAttempt)
        .values(key=_key(*parts), count=1, expires_at=now + window)
        .on_conflict_do_update(
            index_elements=[AuthAttempt.key],
            set_={
                "count": case((expired, 1), else_=AuthAttempt.count + 1),
                "expires_at": case((expired, now + window), else_=AuthAttempt.expires_at),
            },
        )
        .returning(AuthAttempt.count)
    )
    count = db.execute(statement).scalar_one()
    db.commit()
    if count == 1:  # a new window: a good moment to clear out finished ones
        db.query(AuthAttempt).filter(AuthAttempt.expires_at <= now).delete(synchronize_session=False)
        db.commit()
    return count > limit


def clear_attempts(db: Session, *parts) -> None:
    db.query(AuthAttempt).filter(AuthAttempt.key == _key(*parts)).delete(synchronize_session=False)
    db.commit()
