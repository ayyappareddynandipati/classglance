import base64
from datetime import datetime, timedelta, timezone
from typing import Optional

import cv2
import numpy as np
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session, selectinload

from ..api import deps
from ..core import config
from ..core.database import dialect_insert, get_db
from ..models.models import AttendanceLog, AttendanceRequest, AttendanceSession, Section, Student, User, now_ist
from ..schemas.attendance import (
    AttendanceRequestReview,
    LowAttendanceAlertRequest,
    ManualAttendanceRequest,
    StudentAttendanceRequestCreate,
)
from ..services.audit import record_audit
from ..services.email_service import (
    send_attendance_email,
    send_attendance_marked_email,
    send_low_attendance_email,
)
from ..services.embeddings import (
    MATCH_THRESHOLD,
    assign_matches,
    decode_embedding,
    suggest_matches,
    threshold_for_face,
)
from ..services.face_recognition import face_service
from ..services.form_checks import date_range, required
from ..services.liveness import liveness_verifier

IST = timezone(timedelta(hours=5, minutes=30))
ALLOWED_MANUAL_STATUSES = {"Present", "Late", "Absent", "Excused"}
ATTENDED_STATUSES = {"Present", "Late", "Excused"}

router = APIRouter()


def _is_leave_day(session_id: str) -> bool:
    """A leave can be for a day without a class; its session_id is then the date alone, like 2026-12-24."""
    try:
        return datetime.strptime(session_id, "%Y-%m-%d").strftime("%Y-%m-%d") == session_id
    except ValueError:
        return False


def _is_class(session_id_column):
    """SQL for the opposite of _is_leave_day. Older versions saved approved leaves as classes; they are never counted."""
    return session_id_column.not_like("____-__-__")


def _visible_logs(db: Session, current_user: User, logs: list[AttendanceLog]) -> list[AttendanceLog]:
    """The logs of students this user may see. Refused when the class has logs but none of them are."""
    assigned = deps.get_faculty_assigned_section_ids(db, current_user)
    if assigned is None or not logs:
        return logs
    visible = [log for log in logs if log.student and log.student.section_id in assigned]
    if not visible:
        raise HTTPException(status_code=403, detail="Not authorized for this section")
    return visible


def _ensure_class_access(db: Session, current_user: User, section_id: int, session_id: str) -> None:
    """Writing needs access to the section and to the class: one teacher must not write into another's class."""
    deps.ensure_section_access(db, current_user, section_id)
    if _is_leave_day(session_id):
        raise HTTPException(status_code=400, detail="This is a leave day, not a class. Start a session first.")
    owner = db.query(AttendanceSession.section_id).filter(AttendanceSession.session_id == session_id).scalar()
    if owner is not None:
        deps.ensure_section_access(db, current_user, owner)


def _upsert_session_metadata(
    db: Session,
    session_id: str,
    section_id: Optional[int],
    subject: Optional[str],
    faculty_id: Optional[int],
) -> None:
    cleaned_subject = (subject or "").strip() or None
    existing = db.query(AttendanceSession).filter(AttendanceSession.session_id == session_id).first()
    if existing:
        if cleaned_subject and not existing.subject:
            existing.subject = cleaned_subject
            db.commit()
        return

    # Another request may create the same session at this moment; the first one wins.
    db.execute(
        dialect_insert(db, AttendanceSession)
        .values(session_id=session_id, section_id=section_id, subject=cleaned_subject, faculty_id=faculty_id)
        .on_conflict_do_nothing(index_elements=[AttendanceSession.session_id])
    )
    _excuse_students_on_leave(db, session_id)
    db.commit()


def _excuse_students_on_leave(db: Session, session_id: str) -> None:
    """Mark students as excused when their leave for the day of this class is already approved.

    A status they already have in this class stays. The caller commits.
    """
    held = db.query(AttendanceSession).filter(AttendanceSession.session_id == session_id).one()
    on_leave = (
        db.query(AttendanceRequest.student_id)
        .join(Student, AttendanceRequest.student_id == Student.id)
        .filter(
            Student.section_id == held.section_id,
            AttendanceRequest.request_type == "leave",
            AttendanceRequest.status == "Approved",
            AttendanceRequest.session_id == held.created_at.strftime("%Y-%m-%d"),
        )
        .distinct()
    )
    for (student_id,) in on_leave.all():
        save_attendance(db, student_id, session_id, "Excused", 1.0, overwrite=False, at=held.created_at)


def _excuse_leave_day(db: Session, student: Student, day: str) -> None:
    """Mark the student as excused from the classes already held on an approved leave day.

    A class the student came to stays as it is. The caller commits.
    """
    start, end = date_range(day, day)
    held = db.query(AttendanceSession).filter(
        AttendanceSession.section_id == student.section_id,
        AttendanceSession.created_at.between(start, end),
        _is_class(AttendanceSession.session_id),
    )
    came_to = {
        session_id
        for (session_id,) in db.query(AttendanceLog.session_id).filter(
            AttendanceLog.student_id == student.id, AttendanceLog.status.in_(ATTENDED_STATUSES)
        )
    }
    for session in held.all():
        if session.session_id not in came_to:
            save_attendance(db, student.id, session.session_id, "Excused", 1.0, overwrite=True, at=session.created_at)


def save_attendance(
    db: Session,
    student_id: int,
    session_id: str,
    status: str,
    confidence: float,
    *,
    overwrite: bool,
    at: Optional[datetime] = None,
) -> bool:
    """Save a student's status for a session, keeping one row per student and session.

    If the row exists, its status is replaced when `overwrite` is true and left alone otherwise.
    A new row gets the time `at`, or now. Pass the time of the class when it was held earlier, so that
    date filters find the row on the right day.
    One database step decides this, so requests arriving together cannot create two rows.
    Returns True if a row was added or changed. The caller commits.
    """
    statement = dialect_insert(db, AttendanceLog).values(
        student_id=student_id,
        session_id=session_id,
        status=status,
        confidence_score=confidence,
        timestamp=at or now_ist(),
    )
    one_row = [AttendanceLog.student_id, AttendanceLog.session_id]
    if overwrite:
        statement = statement.on_conflict_do_update(index_elements=one_row, set_={"status": status})
    else:
        statement = statement.on_conflict_do_nothing(index_elements=one_row)
    return db.execute(statement.returning(AttendanceLog.id)).scalar() is not None


def _compute_analytics_rows(
    db: Session,
    section_id: Optional[int],
    assigned: Optional[set[int]],
    threshold: float,
) -> list[dict]:
    section_query = db.query(Section)
    if assigned is not None:
        section_query = section_query.filter(Section.id.in_(assigned))
    if section_id is not None:
        section_query = section_query.filter(Section.id == section_id)
    sections = section_query.all()
    section_ids = [sec.id for sec in sections]

    # Three queries for all sections together, not three per section.
    students_by_section: dict[int, list[Student]] = {}
    for student in db.query(Student).filter(Student.section_id.in_(section_ids)).order_by(Student.roll_number):
        students_by_section.setdefault(student.section_id, []).append(student)

    sessions_by_section: dict[int, set[str]] = {}
    for sec_id, sid in db.query(AttendanceSession.section_id, AttendanceSession.session_id).filter(
        AttendanceSession.section_id.in_(section_ids), _is_class(AttendanceSession.session_id)
    ):
        sessions_by_section.setdefault(sec_id, set()).add(sid)

    logs_by_student: dict[int, dict[str, str]] = {}
    for sec_id, student_id, sid, status in (
        db.query(Student.section_id, AttendanceLog.student_id, AttendanceLog.session_id, AttendanceLog.status)
        .join(Student, AttendanceLog.student_id == Student.id)
        .filter(Student.section_id.in_(section_ids), _is_class(AttendanceLog.session_id))
    ):
        sessions_by_section.setdefault(sec_id, set()).add(sid)
        logs_by_student.setdefault(student_id, {})[sid] = status

    results = []
    for sec in sections:
        total_sessions = len(sessions_by_section.get(sec.id, ()))
        for student in students_by_section.get(sec.id, []):
            status_map = logs_by_student.get(student.id, {})
            present_count = sum(1 for st in status_map.values() if st == "Present")
            late_count = sum(1 for st in status_map.values() if st == "Late")
            excused_count = sum(1 for st in status_map.values() if st == "Excused")
            attended_count = present_count + late_count + excused_count
            percentage = (attended_count / total_sessions * 100.0) if total_sessions > 0 else 0.0
            results.append(
                {
                    "student_id": student.id,
                    "name": student.name,
                    "roll_number": student.roll_number,
                    "email": student.email,
                    "section_id": sec.id,
                    "section_name": sec.name,
                    "total_sessions": total_sessions,
                    "present_count": present_count,
                    "late_count": late_count,
                    "excused_count": excused_count,
                    "attended_count": attended_count,
                    "attendance_percentage": round(percentage, 1),
                    "below_threshold": total_sessions > 0 and percentage < threshold,
                }
            )
    return results


def _face_photo(img, box) -> Optional[str]:
    """A small picture of one face, as a data URL for the teacher's screen. It is never stored."""
    x, y, width, height = (int(value) for value in box)
    margin = max(width, height) // 4
    crop = img[max(0, y - margin) : y + height + margin, max(0, x - margin) : x + width + margin]
    if crop.size == 0:
        return None
    ok, jpeg = cv2.imencode(".jpg", _shrink_to(crop, 160))
    return "data:image/jpeg;base64," + base64.b64encode(jpeg).decode() if ok else None


def match_faces_in_image(db: Session, img, section_id: int) -> list[dict]:
    """Detect faces and match each to at most one enrolled student of the section.

    Returns one dict per face: bbox, face_img, student (Student or None), confidence, too_small, and
    suggestion (who an unmatched face might be, for the teacher to check, or None).
    Writes nothing.
    """
    faces = face_service.preprocess_image(img)
    # Load every current-model embedding for this section into one matrix.
    students = {s.id: s for s in db.query(Student).options(selectinload(Student.embeddings)).filter(Student.section_id == section_id).all()}
    known_vectors, known_owner_ids = [], []
    for student in students.values():
        for embed in student.embeddings:
            vector = decode_embedding(embed.embedding_vector)
            if vector is not None:
                known_vectors.append(vector)
                known_owner_ids.append(student.id)
    known_matrix = np.vstack(known_vectors) if known_vectors else None

    face_vectors = [face_service.generate_embedding(face["face_img"]) for face in faces]
    face_thresholds = [threshold_for_face(face["box"][2]) for face in faces]
    matches = assign_matches(face_vectors, known_matrix, known_owner_ids, face_thresholds=face_thresholds)
    suggested = suggest_matches(face_vectors, known_matrix, known_owner_ids, matches)
    return [
        {
            "bbox": face["box"],
            "face_img": face["face_img"],
            "student": students[student_id] if student_id is not None else None,
            "confidence": similarity,
            "too_small": student_id is None and face_thresholds[i] > MATCH_THRESHOLD,
            "suggestion": _suggestion(img, face["box"], students[suggested[i]]) if suggested[i] is not None else None,
        }
        for i, (face, (student_id, similarity)) in enumerate(zip(faces, matches, strict=True))
    ]


def _suggestion(img, box, student: Student) -> dict:
    return {
        "student": {"id": student.id, "name": student.name, "roll_number": student.roll_number},
        "photo": _face_photo(img, box),
    }


def _unknown_face(match: dict) -> dict:
    return {
        "bbox": match["bbox"],
        "status": "Unknown",
        "student": None,
        "name": "Unknown",
        "roll_number": None,
        "confidence": match["confidence"],
        "too_small": match["too_small"],
        "suggestion": match["suggestion"],
    }


def _decode_upload(contents: bytes):
    img = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Could not read the uploaded image")
    return img


DEMO_PREVIEW_MAX_BYTES = 10 * 1024 * 1024
DEMO_PREVIEW_MAX_SIDE = 2560


def _shrink_to(img, max_side: int):
    """Scale an image down so its longer side is at most max_side (the public demo runs on a small server)."""
    height, width = img.shape[:2]
    scale = max_side / max(height, width)
    if scale >= 1:
        return img
    return cv2.resize(img, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)


@router.post("/demo-preview")
async def demo_recognition_preview(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_faculty: User = Depends(deps.get_current_staff),
):
    """Live demo only: run real recognition against the demo class and save nothing."""
    if not config.settings.DEMO_MODE:
        raise HTTPException(status_code=404, detail="Not Found")
    from ..demo.seed import DEMO_SECTION_NAME

    section = db.query(Section).filter(Section.name == DEMO_SECTION_NAME).first()
    if section is None:
        raise HTTPException(status_code=503, detail="Demo data is not set up yet")
    contents = await file.read(DEMO_PREVIEW_MAX_BYTES + 1)
    if len(contents) > DEMO_PREVIEW_MAX_BYTES:
        raise HTTPException(status_code=413, detail="Photo is too large for the demo (max 10 MB)")
    img = _shrink_to(_decode_upload(contents), DEMO_PREVIEW_MAX_SIDE)

    faces = []
    for match in match_faces_in_image(db, img, section.id):
        student = match["student"]
        if student is None:
            faces.append(_unknown_face(match) | {"liveness_verified": True})
            continue
        faces.append(
            {
                "bbox": match["bbox"],
                "status": "Identified",
                "student": {"id": student.id, "name": student.name, "roll_number": student.roll_number},
                "name": student.name,
                "roll_number": student.roll_number,
                "confidence": match["confidence"],
                "too_small": False,
                "liveness_verified": True,
            }
        )
    return {"faces": faces, "preview": True}


@router.post("/recognize")
async def recognize_faces(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    section_id: int = Form(...),
    session_id: str = Form(...),
    subject: Optional[str] = Form(None),
    require_liveness: bool = Form(False),
    db: Session = Depends(get_db),
    current_faculty: User = Depends(deps.get_current_staff),
):
    _ensure_class_access(db, current_faculty, section_id, session_id)
    img = _decode_upload(await file.read())

    _upsert_session_metadata(db, session_id, section_id, subject, current_faculty.id)
    matched = match_faces_in_image(db, img, section_id)
    faces = [{"face_img": m["face_img"], "box": m["bbox"]} for m in matched]

    section = db.query(Section).filter(Section.id == section_id).first()
    section_name = section.name if section else f"Section {section_id}"
    faculty_name = current_faculty.username

    liveness_flags = (
        liveness_verifier.check_liveness(
            session_id,
            [face["face_img"] for face in faces],
            [face["box"] for face in faces],
        )
        if require_liveness and faces
        else [True for _ in faces]
    )

    already_marked = {
        student_id
        for (student_id,) in db.query(AttendanceLog.student_id).filter(AttendanceLog.session_id == session_id)
    }

    response_data = []
    for i, (face, match) in enumerate(zip(faces, matched, strict=True)):
        student, similarity = match["student"], match["confidence"]
        if student is None:
            suggestion = match["suggestion"]
            if suggestion and (not liveness_flags[i] or suggestion["student"]["id"] in already_marked):
                match["suggestion"] = None
            response_data.append(_unknown_face(match) | {"liveness_verified": liveness_flags[i]})
            continue
        student_id = student.id
        if require_liveness and not liveness_flags[i]:
            response_data.append(
                {
                    "bbox": face["box"],
                    "status": "LivenessPending",
                    "student": {"id": student.id, "name": student.name, "roll_number": student.roll_number},
                    "name": student.name,
                    "roll_number": student.roll_number,
                    "confidence": similarity,
                    "too_small": False,
                    "liveness_verified": False,
                }
            )
            continue

        # A student seen again in the same session is logged only once.
        newly_marked = save_attendance(db, student_id, session_id, "Present", similarity, overwrite=False)
        db.commit()

        if newly_marked and student.email:
            background_tasks.add_task(
                send_attendance_marked_email,
                student.email,
                student.name,
                session_id,
                now_ist(),
                section_name,
                faculty_name,
            )

        response_data.append(
            {
                "bbox": face["box"],
                "status": "Identified",
                "student": {"id": student.id, "name": student.name, "roll_number": student.roll_number},
                "name": student.name,
                "roll_number": student.roll_number,
                "confidence": similarity,
                "too_small": False,
                "liveness_verified": True,
            }
        )

    return {"faces": response_data}


@router.post("/manual")
def manual_attendance_override(
    payload: ManualAttendanceRequest,
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    """Manually mark or update a student's status (Present, Late, Absent) in a session."""
    required(payload.session_id, "Start a session first")
    _ensure_class_access(db, current_staff, payload.section_id, payload.session_id)
    if payload.status not in ALLOWED_MANUAL_STATUSES:
        raise HTTPException(status_code=400, detail=f"Status must be one of {sorted(ALLOWED_MANUAL_STATUSES)}")

    student = (
        db.query(Student).filter(Student.id == payload.student_id, Student.section_id == payload.section_id).first()
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found in this section")

    _upsert_session_metadata(db, payload.session_id, payload.section_id, payload.subject, current_staff.id)

    save_attendance(db, student.id, payload.session_id, payload.status, 1.0, overwrite=True)
    db.commit()
    log = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.session_id == payload.session_id, AttendanceLog.student_id == student.id)
        .one()
    )
    detail_parts = [f"Status: {log.status}"]
    if payload.subject:
        detail_parts.append(f"Subject: {payload.subject}")
    detail_parts.append(f"Session: {payload.session_id}")
    record_audit(
        db,
        current_staff.username,
        "manual_attendance_override",
        f"{student.name} ({student.roll_number})",
        " · ".join(detail_parts),
    )

    return {
        "message": f"Marked {student.name} as {payload.status}",
        "student_id": student.id,
        "student_name": student.name,
        "roll_number": student.roll_number,
        "status": log.status,
        "timestamp": log.timestamp,
    }


@router.get("/sessions")
def list_sessions(
    section_id: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_staff),
):
    """List past attendance sessions, optionally filtered by section and date range."""
    if section_id is not None:
        deps.ensure_section_access(db, current_user, section_id)

    start_dt, end_dt = date_range(start_date, end_date)

    query = (
        db.query(AttendanceLog, Student, Section)
        .join(Student, AttendanceLog.student_id == Student.id)
        .outerjoin(Section, Student.section_id == Section.id)
        .filter(_is_class(AttendanceLog.session_id))
    )

    assigned = deps.get_faculty_assigned_section_ids(db, current_user)
    if assigned is not None:
        query = query.filter(Student.section_id.in_(assigned))
    if section_id is not None:
        query = query.filter(Student.section_id == section_id)
    if start_dt is not None:
        query = query.filter(AttendanceLog.timestamp >= start_dt)
    if end_dt is not None:
        query = query.filter(AttendanceLog.timestamp <= end_dt)

    rows = query.order_by(AttendanceLog.timestamp.desc()).all()

    section_counts = {}
    for (sec_id,) in db.query(Student.section_id).all():
        if sec_id is not None:
            section_counts[sec_id] = section_counts.get(sec_id, 0) + 1

    meta_by_session = {
        meta.session_id: meta.subject for meta in db.query(AttendanceSession).all() if meta.subject
    }

    grouped = {}
    for log, student, section in rows:
        key = (log.session_id, student.section_id)
        entry = grouped.get(key)
        if entry is None:
            entry = {
                "session_id": log.session_id,
                "section_id": student.section_id,
                "section_name": section.name if section else "N/A",
                "subject": meta_by_session.get(log.session_id),
                "started_at": log.timestamp,
                "last_logged_at": log.timestamp,
                "present_count": 0,
                "late_count": 0,
                "absent_count": 0,
                "total_students": section_counts.get(student.section_id, 0),
            }
            grouped[key] = entry
        if log.timestamp < entry["started_at"]:
            entry["started_at"] = log.timestamp
        if log.timestamp > entry["last_logged_at"]:
            entry["last_logged_at"] = log.timestamp
        if log.status == "Present":
            entry["present_count"] += 1
        elif log.status == "Late":
            entry["late_count"] += 1
        elif log.status == "Absent":
            entry["absent_count"] += 1

    return sorted(grouped.values(), key=lambda item: item["started_at"], reverse=True)


@router.get("/analytics")
def get_section_analytics(
    section_id: Optional[int] = None,
    threshold: float = 75.0,
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    """Per-student attendance summary and defaulter flag across sessions."""
    if section_id is not None:
        deps.ensure_section_access(db, current_staff, section_id)
    assigned = deps.get_faculty_assigned_section_ids(db, current_staff)
    rows = _compute_analytics_rows(db, section_id, assigned, threshold)
    defaulters = [row for row in rows if row["below_threshold"]]
    return {
        "threshold": threshold,
        "students": rows,
        "defaulters_count": len(defaulters),
    }


@router.post("/alerts/low-attendance")
def send_low_attendance_alerts(
    payload: LowAttendanceAlertRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    """Send e-mail notices to students in a section whose attendance is below threshold."""
    deps.ensure_section_access(db, current_staff, payload.section_id)
    section = db.query(Section).filter(Section.id == payload.section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    rows = _compute_analytics_rows(db, payload.section_id, None, payload.threshold)
    notified = []
    skipped_no_email = []
    for row in rows:
        if not row["below_threshold"]:
            continue
        if not row["email"]:
            skipped_no_email.append(row["roll_number"])
            continue
        background_tasks.add_task(
            send_low_attendance_email,
            row["email"],
            row["name"],
            section.name,
            row["attendance_percentage"],
            payload.threshold,
        )
        notified.append(row["roll_number"])

    record_audit(
        db,
        current_staff.username,
        "low_attendance_alerts",
        section.name,
        f"notified={len(notified)} threshold={payload.threshold}",
    )
    return {
        "message": f"Queued {len(notified)} low-attendance alert(s)",
        "notified_count": len(notified),
        "notified_students": notified,
        "skipped_no_email": skipped_no_email,
    }


@router.get("/register")
def export_attendance_register(
    section_id: int,
    subject: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    format: str = "excel",
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    """Export a Students x Sessions attendance register matrix (P/L/E/A) as CSV or Excel."""
    import io

    import pandas as pd
    from fastapi.responses import StreamingResponse

    deps.ensure_section_access(db, current_staff, section_id)
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    start_dt, end_dt = date_range(start_date, end_date)

    students =db.query(Student).filter(Student.section_id == section_id).order_by(Student.roll_number).all()
    if not students:
        raise HTTPException(status_code=404, detail="No students found in this section")

    student_ids = [s.id for s in students]
    query = db.query(AttendanceLog).filter(
        AttendanceLog.student_id.in_(student_ids), _is_class(AttendanceLog.session_id)
    )
    if start_dt is not None:
        query = query.filter(AttendanceLog.timestamp >= start_dt)
    if end_dt is not None:
        query = query.filter(AttendanceLog.timestamp <= end_dt)
    logs = query.order_by(AttendanceLog.timestamp.asc()).all()

    meta_by_session = {m.session_id: m.subject for m in db.query(AttendanceSession).all()}
    if subject:
        target_subj = subject.strip().lower()
        logs = [log for log in logs if (meta_by_session.get(log.session_id) or "").strip().lower() == target_subj]

    session_order = []
    seen_sessions = set()
    log_lookup: dict[tuple[int, str], str] = {}
    for log in logs:
        # A class where nobody was marked is not listed, and one student's leave must not change that.
        if log.status != "Excused" and log.session_id not in seen_sessions:
            seen_sessions.add(log.session_id)
            session_order.append(log.session_id)
        log_lookup[(log.student_id, log.session_id)] = log.status

    if not session_order:
        raise HTTPException(status_code=404, detail="No sessions found matching these filters")

    code_map = {"Present": "P", "Late": "L", "Excused": "E", "Absent": "A"}
    rows = []
    for stu in students:
        row = {"Roll Number": stu.roll_number, "Name": stu.name}
        attended = 0
        for sid in session_order:
            st = log_lookup.get((stu.id, sid), "Absent")
            if st in ATTENDED_STATUSES:
                attended += 1
            col_label = sid.split("T")[0]
            if col_label in row:
                col_label = sid[:16]
            row[col_label] = code_map.get(st, "A")
        row["Attended"] = attended
        row["Total Sessions"] = len(session_order)
        row["Attendance %"] = round(attended / len(session_order) * 100.0, 1)
        rows.append(row)

    df = pd.DataFrame(rows)
    if format.lower() == "csv":
        return StreamingResponse(
            iter([df.to_csv(index=False)]),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=register_{section.name}.csv"},
        )

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Register")
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=register_{section.name}.xlsx"},
    )


@router.get("/logs/{session_id}")
def get_session_logs(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_staff),
):
    logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.session_id == session_id, _is_class(AttendanceLog.session_id))
        .all()
    )
    logs = _visible_logs(db, current_user, logs)
    meta = db.query(AttendanceSession).filter(AttendanceSession.session_id == session_id).first()
    subject = meta.subject if meta else None

    results = []
    for log in logs:
        results.append(
            {
                "student_id": log.student_id,
                "student_name": log.student.name,
                "roll_number": log.student.roll_number,
                "timestamp": log.timestamp,
                "status": log.status,
                "confidence_score": log.confidence_score,
                "subject": subject,
            }
        )
    return results


@router.get("/export/{session_id}")
async def export_attendance(
    session_id: str,
    format: str = "csv",  # csv or excel
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_staff),
):
    """Export attendance report as CSV or Excel"""
    import io

    import pandas as pd
    from fastapi.responses import StreamingResponse

    logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.session_id == session_id, _is_class(AttendanceLog.session_id))
        .all()
    )

    if not logs:
        raise HTTPException(status_code=404, detail="No attendance records found for this session")
    logs = _visible_logs(db, current_user, logs)

    meta = db.query(AttendanceSession).filter(AttendanceSession.session_id == session_id).first()
    subject = meta.subject if meta and meta.subject else "N/A"

    data = []
    for log in logs:
        data.append(
            {
                "Student ID": log.student_id,
                "Name": log.student.name,
                "Roll Number": log.student.roll_number,
                "Section": log.student.section.name if log.student.section else "N/A",
                "Subject": subject,
                "Timestamp": log.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
                "Status": log.status,
                "Confidence Score": None if log.confidence_score is None else round(log.confidence_score, 4),
            }
        )

    df = pd.DataFrame(data)

    if format.lower() == "excel":
        output = io.BytesIO()
        with pd.ExcelWriter(output, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name="Attendance")
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename=attendance_{session_id}.xlsx"},
        )

    return StreamingResponse(
        iter([df.to_csv(index=False)]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=attendance_{session_id}.csv"},
    )


@router.get("/my-logs")
def get_my_logs(
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_active_student),
):
    """Get attendance logs for the logged-in student"""
    student = db.query(Student).filter(Student.roll_number == current_user.username).first()

    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found for this user")

    start_dt, end_dt = date_range(start_date, end_date)

    query = db.query(AttendanceLog).filter(
        AttendanceLog.student_id == student.id, _is_class(AttendanceLog.session_id)
    )
    if status:
        query = query.filter(AttendanceLog.status == status)
    if start_dt is not None:
        query = query.filter(AttendanceLog.timestamp >= start_dt)
    if end_dt is not None:
        query = query.filter(AttendanceLog.timestamp <= end_dt)

    logs = query.order_by(AttendanceLog.timestamp.desc()).all()
    session_ids = {log.session_id for log in logs}
    meta_by_session = (
        {
            m.session_id: m.subject
            for m in db.query(AttendanceSession).filter(AttendanceSession.session_id.in_(session_ids)).all()
        }
        if session_ids
        else {}
    )

    return [
        {
            "session_id": log.session_id,
            "subject": meta_by_session.get(log.session_id),
            "timestamp": log.timestamp,
            "status": log.status,
            "confidence": log.confidence_score,
        }
        for log in logs
    ]


def _collect_student_section_sessions(db: Session, student: Student) -> tuple[dict[str, str], dict[str, datetime | None], dict[str, str]]:
    """Collect subject, start timestamp, and student status maps for every session in student's section."""
    logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.student_id == student.id, _is_class(AttendanceLog.session_id))
        .all()
    )
    in_section = student.section_id is not None
    section_sessions = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.section_id == student.section_id, _is_class(AttendanceSession.session_id))
        .all()
        if in_section
        else []
    )
    meta_by_session = {m.session_id: (m.subject or "General") for m in section_sessions}
    started_by_session: dict[str, datetime | None] = {m.session_id: m.created_at for m in section_sessions}

    section_student_ids = [
        r[0] for r in db.query(Student.id).filter(Student.section_id == student.section_id).all()
    ] if in_section else []
    section_logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.student_id.in_(section_student_ids), _is_class(AttendanceLog.session_id))
        .all()
        if section_student_ids
        else []
    )
    all_session_ids = {r.session_id for r in section_logs} | set(meta_by_session.keys()) | {log.session_id for log in logs}

    for r in section_logs:
        if r.timestamp and (
            r.session_id not in started_by_session
            or started_by_session[r.session_id] is None
            or r.timestamp < started_by_session[r.session_id]
        ):
            started_by_session[r.session_id] = r.timestamp

    extra_meta = (
        db.query(AttendanceSession).filter(AttendanceSession.session_id.in_(all_session_ids)).all()
        if all_session_ids
        else []
    )
    for m in extra_meta:
        meta_by_session[m.session_id] = m.subject or "General"
        if m.created_at and (
            m.session_id not in started_by_session or started_by_session[m.session_id] is None
        ):
            started_by_session[m.session_id] = m.created_at

    for sid in all_session_ids:
        meta_by_session.setdefault(sid, "General")
        started_by_session.setdefault(sid, None)

    student_status = {log.session_id: log.status for log in logs}
    return meta_by_session, started_by_session, student_status


@router.get("/my-sessions")
def get_my_sessions(
    date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_active_student),
):
    """List class sessions that occurred in the student's section, optionally filtered by YYYY-MM-DD."""
    date_range(date, None)  # refuses anything that is not a date

    student = db.query(Student).filter(Student.roll_number == current_user.username).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found for this user")

    meta_by_session, started_by_session, student_status = _collect_student_section_sessions(db, student)
    sessions = []
    for sid, subject in meta_by_session.items():
        started_at = started_by_session.get(sid)
        if started_at:
            session_date = started_at.strftime("%Y-%m-%d")
        elif len(sid) >= 10 and sid[4:5] == "-" and sid[7:8] == "-":
            session_date = sid[:10]
        else:
            session_date = ""

        if date and session_date != date.strip():
            continue

        sessions.append(
            {
                "session_id": sid,
                "subject": subject,
                "session_date": session_date,
                "started_at": started_at,
                "my_status": student_status.get(sid, "Not Marked"),
            }
        )

    sessions.sort(key=lambda s: str(s["started_at"] or s["session_id"]), reverse=True)
    return sessions


@router.get("/my-summary")
def get_my_subject_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_active_student),
):
    """Subject-wise attendance breakdown for the logged-in student."""
    student = db.query(Student).filter(Student.roll_number == current_user.username).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found for this user")

    meta_by_session, _, student_status = _collect_student_section_sessions(db, student)
    by_subject: dict[str, dict] = {}
    for sid, subj in meta_by_session.items():
        bucket = by_subject.setdefault(
            subj,
            {
                "subject": subj,
                "total_sessions": 0,
                "present_count": 0,
                "late_count": 0,
                "excused_count": 0,
                "attended_count": 0,
            },
        )
        bucket["total_sessions"] += 1
        st = student_status.get(sid)
        if st == "Present":
            bucket["present_count"] += 1
            bucket["attended_count"] += 1
        elif st == "Late":
            bucket["late_count"] += 1
            bucket["attended_count"] += 1
        elif st == "Excused":
            bucket["excused_count"] += 1
            bucket["attended_count"] += 1

    rows = []
    for bucket in sorted(by_subject.values(), key=lambda x: x["subject"]):
        total = bucket["total_sessions"]
        pct = round(bucket["attended_count"] / total * 100.0, 1) if total > 0 else 0.0
        rows.append({**bucket, "attendance_percentage": pct})
    return rows


@router.post("/requests")
def create_attendance_request(
    payload: StudentAttendanceRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_active_student),
):
    student = db.query(Student).filter(Student.roll_number == current_user.username).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found")

    req_type = (payload.request_type or "").strip().lower()
    if req_type not in {"correction", "leave"}:
        raise HTTPException(status_code=400, detail="request_type must be 'correction' or 'leave'")
    session_id = (payload.session_id or "").strip()
    leave_day = req_type == "leave" and _is_leave_day(session_id)
    if not leave_day:
        if session_id not in _collect_student_section_sessions(db, student)[0]:
            message = (
                "Choose the date of your leave"
                if req_type == "leave"
                else "Choose one of your past classes for a correction"
            )
            raise HTTPException(status_code=400, detail=message)
    reason = required(payload.reason, "Write a reason for your request")

    already_sent = db.query(AttendanceRequest.id).filter(
        AttendanceRequest.student_id == student.id,
        AttendanceRequest.session_id == session_id,
        AttendanceRequest.request_type == req_type,
        AttendanceRequest.status == "Pending",
    )
    if already_sent.first():
        raise HTTPException(
            status_code=400, detail="You already sent this request. Please wait for your teacher's answer."
        )

    req = AttendanceRequest(
        student_id=student.id,
        session_id=session_id,
        subject=(payload.subject or "").strip() or None,
        request_type=req_type,
        reason=reason,
        status="Pending",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return {
        "id": req.id,
        "session_id": req.session_id,
        "subject": req.subject,
        "request_type": req.request_type,
        "reason": req.reason,
        "status": req.status,
        "created_at": req.created_at,
    }


@router.get("/requests")
def list_attendance_requests(
    status: Optional[str] = None,
    section_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
):
    if current_user.role == "student":
        student = db.query(Student).filter(Student.roll_number == current_user.username).first()
        if not student:
            return []
        query = db.query(AttendanceRequest).filter(AttendanceRequest.student_id == student.id)
        if status:
            query = query.filter(AttendanceRequest.status == status)
        rows = query.order_by(AttendanceRequest.id.desc()).all()
        return [
            {
                "id": r.id,
                "student_id": r.student_id,
                "student_name": student.name,
                "roll_number": student.roll_number,
                "session_id": r.session_id,
                "subject": r.subject,
                "request_type": r.request_type,
                "reason": r.reason,
                "status": r.status,
                "reviewed_by": r.reviewed_by,
                "created_at": r.created_at,
            }
            for r in rows
        ]

    if current_user.role not in ("faculty", "admin"):
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if section_id is not None:
        deps.ensure_section_access(db, current_user, section_id)

    query = db.query(AttendanceRequest, Student, Section).join(
        Student, AttendanceRequest.student_id == Student.id
    ).outerjoin(Section, Student.section_id == Section.id)

    assigned = deps.get_faculty_assigned_section_ids(db, current_user)
    if assigned is not None:
        query = query.filter(Student.section_id.in_(assigned))
    if section_id is not None:
        query = query.filter(Student.section_id == section_id)
    if status:
        query = query.filter(AttendanceRequest.status == status)

    rows = query.order_by(AttendanceRequest.id.desc()).all()
    return [
        {
            "id": r.id,
            "student_id": s.id,
            "student_name": s.name,
            "roll_number": s.roll_number,
            "section_id": s.section_id,
            "section_name": sec.name if sec else "N/A",
            "session_id": r.session_id,
            "subject": r.subject,
            "request_type": r.request_type,
            "reason": r.reason,
            "status": r.status,
            "reviewed_by": r.reviewed_by,
            "created_at": r.created_at,
        }
        for r, s, sec in rows
    ]


@router.put("/requests/{request_id}")
def review_attendance_request(
    request_id: int,
    payload: AttendanceRequestReview,
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    if payload.status not in {"Approved", "Rejected"}:
        raise HTTPException(status_code=400, detail="Status must be 'Approved' or 'Rejected'")

    req = db.query(AttendanceRequest).filter(AttendanceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")

    student = db.query(Student).filter(Student.id == req.student_id).first()
    # A student without a section is for the admin only.
    deps.ensure_section_access(db, current_staff, student.section_id if student else None)
    if req.status in {"Approved", "Rejected"}:
        raise HTTPException(status_code=400, detail=f"This request was already {req.status.lower()}. Refresh the page.")

    leave_day = _is_leave_day(req.session_id)
    if payload.status == "Approved" and leave_day and req.request_type != "leave":
        raise HTTPException(
            status_code=400, detail="There was no class on that day to correct. Reject this request."
        )

    req.status = payload.status
    req.reviewed_by = current_staff.username
    req.reviewed_at = now_ist()

    if payload.status == "Approved" and student and leave_day:
        _excuse_leave_day(db, student, req.session_id)
    elif payload.status == "Approved" and student:
        new_log_status = "Excused" if req.request_type == "leave" else "Present"
        held_at = _collect_student_section_sessions(db, student)[1].get(req.session_id)
        _upsert_session_metadata(db, req.session_id, student.section_id, req.subject, current_staff.id)
        save_attendance(db, student.id, req.session_id, new_log_status, 1.0, overwrite=True, at=held_at)

    db.commit()
    record_audit(
        db,
        current_staff.username,
        f"request_{payload.status.lower()}",
        student.roll_number if student else str(req.student_id),
        f"session={req.session_id} type={req.request_type}",
    )
    return {"message": f"Request {payload.status.lower()}", "status": req.status}


@router.post("/session/{session_id}/complete")
def complete_attendance_session(
    session_id: str,
    section_id: int = Form(...),
    subject: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_faculty: User = Depends(deps.get_current_staff),
):
    _ensure_class_access(db, current_faculty, section_id, session_id)
    liveness_verifier.reset_session(session_id)
    _upsert_session_metadata(db, session_id, section_id, subject, current_faculty.id)
    _excuse_students_on_leave(db, session_id)
    db.commit()

    students = db.query(Student).filter(Student.section_id == section_id).all()
    section_student_ids = [student.id for student in students]
    logs = (
        db.query(AttendanceLog)
        .filter(
            AttendanceLog.session_id == session_id,
            AttendanceLog.student_id.in_(section_student_ids),
        )
        .all()
    )

    present_student_ids = {log.student_id for log in logs if log.status in ATTENDED_STATUSES}

    date_str = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S")

    absent_students = []
    present_students = []

    for student in students:
        status = "Present" if student.id in present_student_ids else "Absent"
        if status == "Absent":
            absent_students.append(
                {
                    "id": student.id,
                    "name": student.name,
                    "roll_number": student.roll_number,
                    "email": student.email,
                }
            )
        else:
            present_students.append(
                {
                    "id": student.id,
                    "name": student.name,
                    "roll_number": student.roll_number,
                    "email": student.email,
                }
            )

        if status == "Absent" and student.email:
            send_attendance_email(student.email, student.name, status, date_str, current_faculty.username)

    return {
        "message": "Session completed. Absent student emails dispatched.",
        "absent_students": absent_students,
        "present_students": present_students,
    }
