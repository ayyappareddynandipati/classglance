from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..api import deps
from ..core.database import get_db
from ..models.models import Section, TimetableSlot, User
from ..schemas.timetable import TimetableCreate
from ..services.audit import record_audit
from ..services.spreadsheet import cell_str, read_uploaded_spreadsheet

router = APIRouter()

VALID_DAYS = {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}


def _hhmm(text: str) -> str | None:
    """'9:00' or '09:00' -> '09:00'; None for anything that isn't a 24-hour HH:MM time."""
    parts = (text or "").strip().split(":")
    if len(parts) != 2 or not all(p.isdigit() for p in parts) or len(parts[1]) != 2:
        return None
    hour, minute = int(parts[0]), int(parts[1])
    if hour > 23 or minute > 59:
        return None
    return f"{hour:02d}:{minute:02d}"


def _overlaps(a_start: str, a_end: str, b_start: str, b_end: str) -> bool:
    # Back-to-back slots (10:00 end, 10:00 start) don't overlap.
    return a_start < b_end and b_start < a_end


@router.post("/")
def create_timetable_slot(
    payload: TimetableCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    section = db.query(Section).filter(Section.id == payload.section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    day = (payload.day_of_week or "").strip().capitalize()
    if day not in VALID_DAYS:
        raise HTTPException(status_code=400, detail=f"day_of_week must be one of {sorted(VALID_DAYS)}")

    subject = (payload.subject or "").strip()
    if not subject:
        raise HTTPException(status_code=400, detail="Subject is required")

    faculty = None
    if payload.faculty_id is not None:
        faculty = db.query(User).filter(User.id == payload.faculty_id, User.role == "faculty").first()
        if not faculty:
            raise HTTPException(status_code=404, detail="Faculty user not found")

    slot = TimetableSlot(
        section_id=section.id,
        faculty_id=faculty.id if faculty else None,
        subject=subject,
        day_of_week=day,
        start_time=payload.start_time.strip(),
        end_time=payload.end_time.strip(),
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)

    record_audit(
        db,
        current_admin.username,
        "timetable_create",
        f"{section.name} ({subject})",
        f"{day} {slot.start_time}-{slot.end_time}",
    )

    return {
        "id": slot.id,
        "section_id": slot.section_id,
        "section_name": section.name,
        "faculty_id": slot.faculty_id,
        "faculty_username": faculty.username if faculty else None,
        "subject": slot.subject,
        "day_of_week": slot.day_of_week,
        "start_time": slot.start_time,
        "end_time": slot.end_time,
    }


@router.post("/import")
async def import_timetable_slots(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Bulk import weekly timetable slots from a CSV or Excel (.xlsx/.xls) file."""
    df = await read_uploaded_spreadsheet(
        file,
        required_any_of=[
            ("section", "section_name", "section_id"),
            ("subject",),
            ("day_of_week", "day"),
            ("start_time", "start"),
            ("end_time", "end"),
        ],
    )

    sections_by_id = {s.id: s for s in db.query(Section).all()}
    sections_by_name = {s.name.strip().lower(): s for s in sections_by_id.values()}
    faculty_by_username = {
        u.username.strip().lower(): u for u in db.query(User).filter(User.role == "faculty").all()
    }
    usernames_by_id = {u.id: u.username for u in faculty_by_username.values()}
    # Every slot already booked, plus the ones this file adds, to catch double-booking.
    booked = []
    for s in db.query(TimetableSlot).all():
        start, end = _hhmm(s.start_time), _hhmm(s.end_time)
        if start and end and s.section_id in sections_by_id:
            booked.append((s.section_id, s.faculty_id, s.day_of_week, start, end, s.subject))

    created = []
    errors = []

    for idx, row in df.iterrows():
        row_num = int(idx) + 2
        raw_section_id = cell_str(row, df.columns, "section_id")
        raw_section_name = cell_str(row, df.columns, "section", "section_name")
        raw_faculty = cell_str(row, df.columns, "faculty", "faculty_username", "username")
        subject = cell_str(row, df.columns, "subject")
        day = cell_str(row, df.columns, "day_of_week", "day").capitalize()
        start_time = cell_str(row, df.columns, "start_time", "start")
        end_time = cell_str(row, df.columns, "end_time", "end")

        sec = None
        if raw_section_id:
            try:
                sec = sections_by_id.get(int(raw_section_id))
            except ValueError:
                errors.append(f"Row {row_num}: invalid section_id '{raw_section_id}'")
                continue
        elif raw_section_name:
            sec = sections_by_name.get(raw_section_name.lower())

        if not sec:
            errors.append(f"Row {row_num}: section '{raw_section_name or raw_section_id}' not found")
            continue
        if not subject:
            errors.append(f"Row {row_num} ({sec.name}): missing subject")
            continue
        if day not in VALID_DAYS:
            errors.append(f"Row {row_num} ({sec.name}): invalid day '{day}'")
            continue
        if not start_time or not end_time:
            errors.append(f"Row {row_num} ({sec.name}): start_time and end_time are required")
            continue
        start, end = _hhmm(start_time), _hhmm(end_time)
        if not start or not end:
            errors.append(
                f"Row {row_num} ({sec.name}): start_time and end_time must be HH:MM in 24-hour time "
                f"(got '{start_time}' - '{end_time}')"
            )
            continue
        if end <= start:
            errors.append(f"Row {row_num} ({sec.name}): end_time {end} must be after start_time {start}")
            continue
        start_time, end_time = start, end

        fac = None
        if raw_faculty and raw_faculty.lower() not in {"any", "any faculty"}:
            fac = faculty_by_username.get(raw_faculty.lower())
            if not fac:
                errors.append(f"Row {row_num} ({sec.name}): faculty '{raw_faculty}' not found")
                continue

        clash = None
        for b_sec, b_fac, b_day, b_start, b_end, b_subject in booked:
            if b_day != day or not _overlaps(start_time, end_time, b_start, b_end):
                continue
            when = f"{sections_by_id[b_sec].name} {b_subject} on {b_day} {b_start}-{b_end}"
            if b_sec == sec.id:
                clash = f"clashes with {when}"
            elif fac and b_fac == fac.id:
                clash = f"{usernames_by_id.get(fac.id, fac.username)} already teaches {when}"
            if clash:
                break
        if clash:
            errors.append(f"Row {row_num} ({sec.name}): {clash}")
            continue

        slot = TimetableSlot(
            section_id=sec.id,
            faculty_id=fac.id if fac else None,
            subject=subject,
            day_of_week=day,
            start_time=start_time,
            end_time=end_time,
        )
        db.add(slot)
        db.flush()
        booked.append((sec.id, slot.faculty_id, day, start_time, end_time, subject))
        created.append(
            {
                "id": slot.id,
                "section_name": sec.name,
                "subject": slot.subject,
                "day_of_week": slot.day_of_week,
                "start_time": slot.start_time,
                "end_time": slot.end_time,
                "faculty_username": fac.username if fac else None,
            }
        )

    db.commit()
    record_audit(
        db,
        current_admin.username,
        "bulk_timetable_import",
        f"{len(created)} slots",
        f"skipped={len(errors)}",
    )
    return {
        "message": f"Imported {len(created)} timetable slot(s), skipped {len(errors)}",
        "created_count": len(created),
        "skipped_count": len(errors),
        "created": created,
        "errors": errors,
    }


@router.get("/")
def list_timetable_slots(
    section_id: Optional[int] = None,
    day_of_week: Optional[str] = None,
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    if section_id is not None:
        deps.ensure_section_access(db, current_staff, section_id)

    query = db.query(TimetableSlot)
    assigned = deps.get_faculty_assigned_section_ids(db, current_staff)
    if assigned is not None:
        query = query.filter(TimetableSlot.section_id.in_(assigned))
    if section_id is not None:
        query = query.filter(TimetableSlot.section_id == section_id)
    if day_of_week:
        query = query.filter(TimetableSlot.day_of_week == day_of_week.strip().capitalize())

    slots = query.order_by(TimetableSlot.day_of_week, TimetableSlot.start_time).all()
    sections = {s.id: s.name for s in db.query(Section).all()}
    users = {u.id: u.username for u in db.query(User).filter(User.role == "faculty").all()}

    return [
        {
            "id": slot.id,
            "section_id": slot.section_id,
            "section_name": sections.get(slot.section_id, f"Section {slot.section_id}"),
            "faculty_id": slot.faculty_id,
            "faculty_username": users.get(slot.faculty_id) if slot.faculty_id else None,
            "subject": slot.subject,
            "day_of_week": slot.day_of_week,
            "start_time": slot.start_time,
            "end_time": slot.end_time,
        }
        for slot in slots
    ]


@router.delete("/{slot_id}")
def delete_timetable_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    slot = db.query(TimetableSlot).filter(TimetableSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Timetable slot not found")
    section = db.query(Section).filter(Section.id == slot.section_id).first()
    target = f"{section.name if section else f'slot:{slot.id}'} ({slot.subject})"
    details = f"{slot.day_of_week} {slot.start_time}-{slot.end_time}"
    db.delete(slot)
    db.commit()
    record_audit(db, current_admin.username, "timetable_delete", target, details)
    return {"message": "Timetable slot deleted"}
