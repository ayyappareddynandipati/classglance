"""One attendance row per student per session, even when two requests arrive together."""

import threading

import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.api import attendance
from app.core.database import Base
from app.models.models import AttendanceLog, AttendanceSession, Section, Student


def add_student(db):
    section = Section(name="CSE-A", academic_year="2026")
    db.add(section)
    db.flush()
    student = Student(name="Asha", roll_number="R1", section_id=section.id)
    db.add(student)
    db.commit()
    return section.id, student.id


def test_the_database_refuses_a_second_row(db):
    _, student_id = add_student(db)
    db.add(AttendanceLog(student_id=student_id, session_id="s1", status="Present"))
    db.commit()
    db.add(AttendanceLog(student_id=student_id, session_id="s1", status="Absent"))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    db.add(AttendanceLog(student_id=student_id, session_id="s2", status="Present"))
    db.commit()


def test_a_face_seen_again_does_not_change_a_teachers_correction(db):
    _, student_id = add_student(db)
    assert attendance.save_attendance(db, student_id, "s1", "Present", 0.8, overwrite=False)
    attendance.save_attendance(db, student_id, "s1", "Late", 1.0, overwrite=True)
    assert not attendance.save_attendance(db, student_id, "s1", "Present", 0.9, overwrite=False)
    db.commit()
    (log,) = db.query(AttendanceLog).all()
    assert (log.status, log.confidence_score) == ("Late", 0.8)
    assert log.timestamp is not None


def test_requests_arriving_together_save_one_row(tmp_path):
    engine = create_engine(
        f"sqlite:///{(tmp_path / 'race.db').as_posix()}", connect_args={"check_same_thread": False, "timeout": 20}
    )
    Base.metadata.create_all(engine)
    make_session = sessionmaker(bind=engine, autoflush=False)
    with make_session() as db:
        section_id, student_id = add_student(db)

    start = threading.Barrier(8)
    created, errors = [], []

    def mark():
        with make_session() as db:
            start.wait()
            try:
                attendance._upsert_session_metadata(db, "s1", section_id, "DBMS", None)
                created.append(attendance.save_attendance(db, student_id, "s1", "Present", 0.8, overwrite=False))
                db.commit()
            except Exception as error:  # reported by the assert below
                errors.append(error)

    threads = [threading.Thread(target=mark) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert errors == []
    assert sorted(created) == [False] * 7 + [True]
    with make_session() as db:
        assert db.query(AttendanceLog).count() == 1
        assert db.query(AttendanceSession).count() == 1
    engine.dispose()
