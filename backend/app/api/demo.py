"""POST /demo/refresh: rebuild the live demo around today. Meant for a daily scheduler.

Off (404) unless DEMO_REFRESH_KEY is set; the caller sends that key in the X-Demo-Key header.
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


@router.post("/refresh")
def refresh_demo(x_demo_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    expected = config.settings.DEMO_REFRESH_KEY
    if not expected:
        raise HTTPException(status_code=404, detail="Not Found")
    if not x_demo_key or not hmac.compare_digest(x_demo_key.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Wrong or missing demo key")
    if not _running.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="A refresh is already running")
    try:
        today = datetime.now(ZoneInfo(seed.DEMO_TIMEZONE)).date()
        summary = seed.refresh_demo_data(db, today)
    finally:
        _running.release()
    logger.info("Demo data refreshed: %s", summary)
    return {"message": "Demo data refreshed", **summary}
