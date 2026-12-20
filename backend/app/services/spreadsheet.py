"""Shared helpers for parsing uploaded CSV and Excel spreadsheets."""

import io
import re
from typing import Iterable, List, Tuple

import openpyxl
import pandas as pd
from fastapi import HTTPException, UploadFile

IMPORT_TEMPLATES = {
    "students": (
        "students_template.xlsx",
        "Students",
        ["name", "roll_number", "email", "section"],
        [["Aarav Sharma", "CS24001", "aarav.sharma@example.com", "3rd Year - CSE - A"]],
    ),
    "sections": (
        "sections_template.xlsx",
        "Sections",
        ["year", "branch", "section"],
        [["3rd Year", "CSE", "A"], ["3rd Year", "CSE", "B"]],
    ),
    "faculty": (
        "faculty_template.xlsx",
        "Faculty",
        ["username", "full_name", "password", "email", "sections"],
        [
            ["prof_sharma", "Dr. Rajesh Sharma", "Faculty@123", "sharma@example.com", "3rd Year - CSE - A"],
            ["prof_mehta", "Prof. Priya Mehta", "", "mehta@example.com", "3rd Year - CSE - A, 3rd Year - CSE - B"],
        ],
    ),
    "timetable": (
        "timetable_template.xlsx",
        "Timetable",
        ["section", "faculty", "subject", "day_of_week", "start_time", "end_time"],
        [["3rd Year - CSE - A", "prof_sharma", "Data Structures", "Monday", "09:00", "10:00"]],
    ),
}


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_valid_email(email: str) -> bool:
    """A practical check for "name@domain.tld" (same rule as the sign-in page's forgot-password form)."""
    return bool(_EMAIL_RE.match(email))


def build_excel_template(target: str) -> tuple[str, bytes]:
    """Generate a ready-to-fill .xlsx template for a bulk import target."""
    spec = IMPORT_TEMPLATES.get((target or "").strip().lower())
    if not spec:
        raise HTTPException(status_code=400, detail="Unsupported import template target")
    filename, sheet_title, headers, sample_rows = spec
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = sheet_title
    ws.append(headers)
    for row in sample_rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return filename, buf.getvalue()


async def read_uploaded_spreadsheet(
    file: UploadFile,
    required_any_of: Iterable[Tuple[str, ...]] = (),
) -> pd.DataFrame:
    """Parse an uploaded CSV or Excel file and normalize column names."""
    contents = await file.read()
    filename = (file.filename or "").lower()
    try:
        if filename.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(contents))
        else:
            df = pd.read_csv(io.BytesIO(contents))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse spreadsheet: {exc}") from None

    df.columns = [str(col).strip().lower().replace(" ", "_") for col in df.columns]

    missing: List[str] = []
    for aliases in required_any_of:
        if not any(alias in df.columns for alias in aliases):
            missing.append("/".join(aliases))
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"File must include required column(s): {', '.join(missing)}",
        )
    return df


def cell_str(row: pd.Series, columns: Iterable[str], *aliases: str) -> str:
    """Return stripped string from the first matching non-null column alias."""
    col_set = set(columns)
    for alias in aliases:
        if alias in col_set:
            val = row.get(alias)
            if val is not None and not pd.isna(val):
                # Excel time/number cells can arrive as datetime.time or float (e.g. 9:00:00)
                if hasattr(val, "strftime"):
                    return val.strftime("%H:%M")
                text = str(val).strip()
                # Clean Excel trailing .0 on integer-like roll numbers or years parsed as float
                if isinstance(val, float) and val.is_integer():
                    return str(int(val))
                return text
    return ""
