"""POST /demo/refresh: rebuild the live demo around today. Meant for a daily scheduler.

Off (404) unless CRON_SECRET or DEMO_REFRESH_KEY is set. The caller sends the secret as
"Authorization: Bearer <secret>" (the usual cron style) or in the older X-Demo-Key header.
"""

import hmac
import logging
import threading
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import get_db
from app.demo import seed

router = APIRouter()
logger = logging.getLogger(__name__)
_running = threading.Lock()


def _bearer_token(authorization: str | None) -> str | None:
    """The token from "Bearer <token>", or None for any other shape."""
    parts = (authorization or "").split(" ")
    if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1]:
        return parts[1]
    return None


def _matches(given: str | None, secrets: list[str]) -> bool:
    if not given:
        return False
    # Compare against every secret (constant time each) so timing doesn't reveal which one matched.
    return any([hmac.compare_digest(given.encode(), s.encode()) for s in secrets])


@router.post("/refresh")
def refresh_demo(
    x_demo_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    secrets = [s for s in (config.settings.CRON_SECRET, config.settings.DEMO_REFRESH_KEY) if s]
    if not secrets:
        raise HTTPException(status_code=404, detail="Not Found")
    if not (_matches(_bearer_token(authorization), secrets) or _matches(x_demo_key, secrets)):
        raise HTTPException(status_code=401, detail="Wrong or missing secret")
    if not _running.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="A refresh is already running")
    try:
        today = datetime.now(ZoneInfo(seed.DEMO_TIMEZONE)).date()
        summary = seed.refresh_demo_data(db, today)
    finally:
        _running.release()
    logger.info("Demo data refreshed: %s", summary)
    return {"message": "Demo data refreshed", **summary}
