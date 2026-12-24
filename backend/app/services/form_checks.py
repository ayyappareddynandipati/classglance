"""Checks shared by the forms. The messages are shown to the user as they are."""

from datetime import datetime
from typing import Optional

from fastapi import HTTPException

from .spreadsheet import is_valid_email


def required(value: Optional[str], message: str) -> str:
    text = (value or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail=message)
    return text


def optional_email(value: Optional[str]) -> str:
    """The trimmed email, or "" when there is none."""
    email = (value or "").strip()
    if email and not is_valid_email(email):
        raise HTTPException(status_code=400, detail="Enter a valid email address, like name@college.edu")
    return email


def _parse_day(text: Optional[str]) -> Optional[datetime]:
    if not (text or "").strip():
        return None
    try:
        return datetime.strptime(text.strip(), "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD.") from None


def date_range(start_date: Optional[str], end_date: Optional[str]) -> tuple[Optional[datetime], Optional[datetime]]:
    """The first and the last moment of a date filter; None for a side that is not set."""
    start, end = _parse_day(start_date), _parse_day(end_date)
    if start and end and start > end:
        raise HTTPException(status_code=400, detail="The start date must be on or before the end date.")
    return start, end.replace(hour=23, minute=59, second=59, microsecond=999999) if end else None
