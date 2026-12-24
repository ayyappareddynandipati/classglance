"""The demo seed builds a complete, repeatable demo world and never touches real data."""

from datetime import date, timedelta

import numpy as np

from app.demo.seed import DEMO_SECTION_NAME, DEMO_USERNAMES, refresh_demo_data
from app.models.models import (
    AttendanceLog,
    AttendanceRequest,
    AttendanceSession,
    AuditLog,
    Embedding,
    FacultySection,
    Section,
    Student,
    TimetableSlot,
    User,
)
from tests.conftest import make_user

TODAY = date(2026, 12, 21)
FAKE_VECTORS = [np.ones(128, dtype=np.float32) * i for i in range(1, 6)]


def _counts(db):
    models = (User, Section, Student, Embedding, FacultySection, TimetableSlot, AttendanceSession,
              AttendanceLog, AttendanceRequest, AuditLog)
    return {m.__name__: db.query(m).count() for m in models}


def _session_dates(db, section_id):
    rows = db.query(AttendanceSession).filter(AttendanceSession.section_id == section_id).all()
    return [r.created_at.date() for r in rows]


def test_refresh_creates_demo_world(db):
    refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)

    users = {u.username: u for u in db.query(User).filter(User.is_demo == 1)}
    assert set(users) == set(DEMO_USERNAMES)
    assert {u.role for u in users.values()} == {"admin", "faculty", "student"}

    section = db.query(Section).filter(Section.name == DEMO_SECTION_NAME).one()
    students = db.query(Student).filter(Student.section_id == section.id).order_by(Student.roll_number).all()
    assert [s.roll_number for s in students] == ["DEMO001", "DEMO002", "DEMO003", "DEMO004", "DEMO005"]
    assert all(len(s.embeddings) >= 1 for s in students)

    karthik = next(s for s in students if s.name == "Karthik Selvam")
    assert karthik.user_id == users["DEMO001"].id
    assert db.query(FacultySection).filter_by(user_id=users["demo_faculty"].id, section_id=section.id).count() == 1
    assert db.query(TimetableSlot).filter(TimetableSlot.section_id == section.id).count() >= 5

    dates = _session_dates(db, section.id)
    assert dates
    assert all(TODAY - timedelta(days=28) <= d < TODAY for d in dates)

    statuses = {log.status for log in db.query(AttendanceLog).all()}
    assert {"Present", "Late", "Absent"} <= statuses
    assert db.query(AttendanceRequest).count() == 2
    assert db.query(AuditLog).filter(AuditLog.actor_username.in_(DEMO_USERNAMES)).count() >= 1


def test_refresh_is_idempotent(db):
    first = refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
    counts = _counts(db)
    second = refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
    assert first == second
    assert _counts(db) == counts


def test_refresh_leaves_real_rows_alone(db):
    real_admin = make_user(db, "real_admin", "pass", "admin")
    real_section = Section(name="3rd Year - CSE - B", academic_year="3rd Year")
    db.add(real_section)
    db.commit()
    real_student = Student(name="Real Person", roll_number="CS24099", section_id=real_section.id)
    db.add(real_student)
    db.commit()
    db.add(AttendanceLog(student_id=real_student.id, session_id="2026-12-01T04:00:00.000Z", status="Present"))
    db.commit()

    refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
    refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)

    assert db.query(User).filter_by(id=real_admin.id, is_demo=0).count() == 1
    assert db.query(Section).filter_by(id=real_section.id).count() == 1
    assert db.query(Student).filter_by(id=real_student.id).count() == 1
    assert db.query(AttendanceLog).filter_by(student_id=real_student.id).count() == 1


def test_refresh_moves_dates_to_today(db):
    refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
    later = TODAY + timedelta(days=7)
    refresh_demo_data(db, later, face_vectors=FAKE_VECTORS)
    section = db.query(Section).filter(Section.name == DEMO_SECTION_NAME).one()
    dates = _session_dates(db, section.id)
    assert max(dates) < later
    assert max(dates) >= later - timedelta(days=2)
    assert min(dates) >= later - timedelta(days=28)


def test_refresh_detaches_real_rows_that_point_at_demo_users(db):
    from app.models.models import PasswordResetOTP, now_ist

    refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
    demo_faculty = db.query(User).filter_by(username="demo_faculty").one()
    real_section = Section(name="3rd Year - CSE - B", academic_year="3rd Year")
    db.add(real_section)
    db.commit()
    slot = TimetableSlot(section_id=real_section.id, faculty_id=demo_faculty.id, subject="DBMS",
                         day_of_week="Monday", start_time="09:00", end_time="10:00")
    session = AttendanceSession(session_id="2026-12-01T03:31:17.123Z", section_id=real_section.id,
                                faculty_id=demo_faculty.id)
    otp = PasswordResetOTP(user_id=demo_faculty.id, otp_hash="x", expires_at=now_ist(), used=0)
    db.add_all([slot, session, otp])
    db.commit()

    refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)

    db.refresh(slot)
    db.refresh(session)
    assert slot.faculty_id is None
    assert session.faculty_id is None
    assert db.query(PasswordResetOTP).count() == 0


def test_refresh_stops_on_real_account_with_a_demo_name(db):
    import pytest

    make_user(db, "demo_admin", "pass", "admin")
    with pytest.raises(RuntimeError, match="demo_admin"):
        refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
    assert db.query(User).filter_by(username="demo_admin", is_demo=0).count() == 1


def test_refresh_stops_on_real_student_with_a_demo_roll(db):
    import pytest

    section = Section(name="3rd Year - CSE - B", academic_year="3rd Year")
    db.add(section)
    db.commit()
    db.add(Student(name="Real", roll_number="DEMO003", section_id=section.id))
    db.commit()
    with pytest.raises(RuntimeError, match="DEMO003"):
        refresh_demo_data(db, TODAY, face_vectors=FAKE_VECTORS)
