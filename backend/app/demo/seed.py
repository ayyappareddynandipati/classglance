"""Build the read-only live demo: three demo accounts, one class of five AI-generated students
and about four weeks of attendance, all dated around "today".

Safe to run again and again: it deletes only demo-owned rows and rebuilds them.
Run: python -m app.demo.seed   (uses today's date in Asia/Kolkata)
The demo accounts can read only this demo data (see get_faculty_assigned_section_ids in app/api/deps.py),
but a separate database for the demo is still the safest choice.
"""

import secrets
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.models import AttendanceLog as Log
from app.models.models import (
    AttendanceRequest,
    AttendanceSession,
    AuditLog,
    Embedding,
    FacultySection,
    PasswordResetOTP,
    Section,
    Student,
    TimetableSlot,
    User,
)
from app.services.embeddings import encode_embedding

DEMO_SECTION_NAME = "Demo - 3rd Year - CSE - A"
DEMO_PHOTO_PATH = Path(__file__).with_name("class_photo.jpg")
DEMO_TIMEZONE = "Asia/Kolkata"
HISTORY_DAYS = 28

DEMO_ACCOUNTS = (
    ("demo_admin", "admin", "Demo Admin"),
    ("demo_faculty", "faculty", "Dr. Rajesh Sharma"),
    # Students sign in with their roll number, and the app finds their record by it.
    ("DEMO001", "student", "Karthik Selvam"),
)
DEMO_USERNAMES = tuple(username for username, _role, _name in DEMO_ACCOUNTS)
# One per face in the class photo, left to right. The first is the demo student's own record.
DEMO_STUDENTS = (
    ("DEMO001", "Karthik Selvam"),
    ("DEMO002", "Amara Okafor"),
    ("DEMO003", "Rohan Malhotra"),
    ("DEMO004", "David Leota"),
    ("DEMO005", "Priya Reddy"),
)
# (weekday 0=Monday, subject, start, end) in IST
TIMETABLE = (
    (0, "Machine Learning", "09:00", "10:00"),
    (0, "Computer Networks", "10:00", "11:00"),
    (1, "Compiler Design", "09:00", "10:00"),
    (2, "Machine Learning", "09:00", "10:00"),
    (3, "Computer Networks", "09:00", "10:00"),
    (4, "Compiler Design", "09:00", "10:00"),
    (4, "Machine Learning", "11:00", "12:00"),
    (5, "Computer Networks", "09:00", "10:00"),
)
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
IST_OFFSET = timedelta(hours=5, minutes=30)


def load_demo_face_vectors() -> list[list[np.ndarray]]:
    """Embeddings for each face in the demo photo, left to right: the face and its mirror image."""
    import cv2

    from app.services.face_recognition import face_service

    img = cv2.imread(str(DEMO_PHOTO_PATH))
    if img is None:
        raise RuntimeError(f"Demo photo not found: {DEMO_PHOTO_PATH}")
    faces = sorted(face_service.preprocess_image(img), key=lambda f: f["box"][0])
    if len(faces) < len(DEMO_STUDENTS):
        raise RuntimeError(f"Expected {len(DEMO_STUDENTS)} faces in the demo photo, found {len(faces)}")
    vectors = []
    for face in faces[: len(DEMO_STUDENTS)]:
        crop = face["face_img"]
        vectors.append([face_service.generate_embedding(crop), face_service.generate_embedding(cv2.flip(crop, 1))])
    return vectors


def _check_no_collisions(db: Session, section: Section | None) -> None:
    """Stop with a clear message rather than overwrite or crash on real rows that use demo names."""
    clashing_users = [u.username for u in db.query(User).filter(User.username.in_(DEMO_USERNAMES), User.is_demo == 0)]
    rolls = [roll for roll, _name in DEMO_STUDENTS]
    query = db.query(Student).filter(Student.roll_number.in_(rolls))
    if section is not None:
        query = query.filter((Student.section_id != section.id) | (Student.section_id.is_(None)))
    clashing_rolls = [s.roll_number for s in query]
    if clashing_users or clashing_rolls:
        raise RuntimeError(
            "Demo data not built: these real accounts or roll numbers use demo names: "
            + ", ".join(clashing_users + clashing_rolls)
        )


def _clear_demo_rows(db: Session) -> None:
    section = db.query(Section).filter(Section.name == DEMO_SECTION_NAME).first()
    _check_no_collisions(db, section)
    if section is not None:
        student_ids = [s.id for s in db.query(Student.id).filter(Student.section_id == section.id)]
        if student_ids:
            for model in (Log, AttendanceRequest, Embedding):
                db.query(model).filter(model.student_id.in_(student_ids)).delete(synchronize_session=False)
            db.query(Student).filter(Student.id.in_(student_ids)).delete(synchronize_session=False)
        db.query(AttendanceSession).filter(AttendanceSession.section_id == section.id).delete(synchronize_session=False)
        db.query(TimetableSlot).filter(TimetableSlot.section_id == section.id).delete(synchronize_session=False)
        db.query(FacultySection).filter(FacultySection.section_id == section.id).delete(synchronize_session=False)
        db.delete(section)
    db.query(AuditLog).filter(AuditLog.actor_username.in_(DEMO_USERNAMES)).delete(synchronize_session=False)
    demo_ids = [u.id for u in db.query(User.id).filter(User.is_demo == 1)]
    if demo_ids:
        db.query(FacultySection).filter(FacultySection.user_id.in_(demo_ids)).delete(synchronize_session=False)
        db.query(PasswordResetOTP).filter(PasswordResetOTP.user_id.in_(demo_ids)).delete(synchronize_session=False)
        for model in (TimetableSlot, AttendanceSession):  # real rows that name a demo faculty keep existing
            db.query(model).filter(model.faculty_id.in_(demo_ids)).update({"faculty_id": None}, synchronize_session=False)
        db.query(Student).filter(Student.user_id.in_(demo_ids)).update({"user_id": None}, synchronize_session=False)
        db.query(User).filter(User.id.in_(demo_ids)).delete(synchronize_session=False)
    db.flush()


def _status_for(student_index: int, day: date, slot_index: int) -> str:
    """Deterministic, varied attendance: mostly present, some late, a few absent."""
    key = student_index * 3 + day.toordinal() + slot_index
    if key % 9 == 0:
        return "Absent"
    if key % 7 == 0:
        return "Late"
    return "Present"


def refresh_demo_data(db: Session, today: date, face_vectors: list | None = None) -> dict:
    """Delete every demo-owned row and rebuild the demo around `today`. Returns row counts."""
    if face_vectors is None:
        face_vectors = load_demo_face_vectors()

    _clear_demo_rows(db)

    users = {}
    for username, role, full_name in DEMO_ACCOUNTS:
        user = User(
            username=username,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
            role=role,
            full_name=full_name,
            first_login=0,
            is_demo=1,
        )
        db.add(user)
        users[role] = user

    section = Section(name=DEMO_SECTION_NAME, academic_year="3rd Year", branch="CSE", section_code="A")
    db.add(section)
    db.flush()
    db.add(FacultySection(user_id=users["faculty"].id, section_id=section.id))

    students = []
    for i, (roll, name) in enumerate(DEMO_STUDENTS):
        student = Student(name=name, roll_number=roll, section_id=section.id)
        if i == 0:
            student.user_id = users["student"].id
        db.add(student)
        students.append(student)
    db.flush()
    for student, vectors in zip(students, face_vectors, strict=False):
        if isinstance(vectors, np.ndarray) and vectors.ndim == 1:
            vectors = [vectors]
        for vector in vectors:
            db.add(Embedding(student_id=student.id, embedding_vector=encode_embedding(vector)))

    for weekday, subject, start, end in TIMETABLE:
        db.add(TimetableSlot(section_id=section.id, faculty_id=users["faculty"].id, subject=subject,
                             day_of_week=WEEKDAYS[weekday], start_time=start, end_time=end))

    sessions, logs = [], 0
    for offset in range(HISTORY_DAYS, 0, -1):
        day = today - timedelta(days=offset)
        for slot_index, (weekday, subject, start, _end) in enumerate(TIMETABLE):
            if day.weekday() != weekday:
                continue
            started = datetime.combine(day, datetime.strptime(start, "%H:%M").time())  # IST, naive like now_ist()
            session_id = (started - IST_OFFSET).strftime("%Y-%m-%dT%H:%M:%S.000Z")
            db.add(AttendanceSession(session_id=session_id, section_id=section.id, subject=subject,
                                     faculty_id=users["faculty"].id, created_at=started))
            sessions.append((session_id, subject))
            for i, student in enumerate(students):
                status = _status_for(i, day, slot_index)
                late_by = timedelta(minutes=12) if status == "Late" else timedelta(minutes=2 + i)
                db.add(Log(student_id=student.id, session_id=session_id, status=status,
                           timestamp=started + late_by,
                           confidence_score=None if status == "Absent" else round(0.62 + 0.05 * i, 3)))
                logs += 1

    absent_sessions = [sid for sid, _ in sessions]
    if absent_sessions:
        db.add(AttendanceRequest(student_id=students[0].id, session_id=absent_sessions[-1], subject=sessions[-1][1],
                                 request_type="correction", reason="I was in class but sat near the back.",
                                 status="Pending"))
        db.add(AttendanceRequest(student_id=students[1].id, session_id=absent_sessions[0], subject=sessions[0][1],
                                 request_type="leave", reason="Medical appointment.", status="Approved",
                                 reviewed_by="demo_faculty",
                                 reviewed_at=datetime.combine(today - timedelta(days=HISTORY_DAYS - 1),
                                                              datetime.min.time())))

    db.add(AuditLog(actor_username="demo_admin", action="create_section", target=DEMO_SECTION_NAME,
                    details="Demo class set up"))
    db.add(AuditLog(actor_username="demo_faculty", action="review_request", target="DEMO002",
                    details="Approved leave request"))
    db.commit()

    return {"users": len(users), "students": len(students), "sessions": len(sessions), "logs": logs}


def main() -> None:
    from app.core.database import SessionLocal

    today = datetime.now(ZoneInfo(DEMO_TIMEZONE)).date()
    db = SessionLocal()
    try:
        print("Demo data refreshed:", refresh_demo_data(db, today))
    finally:
        db.close()


if __name__ == "__main__":
    main()
