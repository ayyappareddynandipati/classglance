"""List pages must not ask the database once per row: the live database is a slow trip away."""

from datetime import datetime

import numpy as np
import pytest
from sqlalchemy import event

from app.api import attendance
from app.models.models import (
    AttendanceLog,
    AttendanceRequest,
    AttendanceSession,
    Embedding,
    FacultySection,
    Section,
    Student,
    TimetableSlot,
    User,
)
from app.services.embeddings import encode_embedding

from .conftest import auth_header, engine, make_user


def add_rows(db, start, count):
    """`count` more of everything: section, teacher, student with a face, class, mark and request."""
    vector = encode_embedding(np.ones(128, dtype=np.float32))
    for i in range(start, start + count):
        section = Section(name=f"S{i}", academic_year="2026-27")
        teacher = User(username=f"t{i}", hashed_password="x", role="faculty", first_login=0)
        db.add_all([section, teacher])
        db.flush()
        student = Student(name=f"N{i}", roll_number=f"R{i}", email="", section_id=section.id)
        db.add_all([student, FacultySection(user_id=teacher.id, section_id=section.id)])
        db.flush()
        me = db.query(Student).filter(Student.roll_number == "ME").first()
        db.add_all(
            [
                Embedding(student_id=student.id, embedding_vector=vector),
                TimetableSlot(
                    section_id=section.id, faculty_id=teacher.id, subject="DBMS",
                    day_of_week="Monday", start_time="09:00", end_time="10:00",
                ),
                AttendanceSession(session_id=f"x{i}", section_id=me.section_id, faculty_id=teacher.id, subject=f"SUB{i}"),
                AttendanceLog(session_id=f"x{i}", student_id=me.id, status="Present", timestamp=datetime.now()),
                AttendanceLog(session_id=f"x{i}", student_id=student.id, status="Present", timestamp=datetime.now()),
                AttendanceRequest(student_id=student.id, session_id=f"x{i}", request_type="leave", reason="r", status="pending"),
                AttendanceRequest(student_id=me.id, session_id=f"x{i}", request_type="leave", reason="r", status="pending"),
            ]
        )
    db.commit()


def count_queries(client, url, headers):
    seen = []

    def on_query(conn, cursor, statement, *args):
        seen.append(statement)

    event.listen(engine, "before_cursor_execute", on_query)
    try:
        res = client.get(url, headers=headers)
    finally:
        event.remove(engine, "before_cursor_execute", on_query)
    assert res.status_code == 200, res.text
    return len(seen)


@pytest.mark.parametrize(
    "who, url",
    [
        ("admin", "/students/"),
        ("admin", "/users/"),
        ("admin", "/sections/"),
        ("admin", "/timetable/"),
        ("admin", "/attendance/sessions"),
        ("admin", "/attendance/analytics"),
        ("admin", "/attendance/requests"),
        ("ME", "/attendance/requests"),
        ("ME", "/attendance/my-logs"),
        ("ME", "/attendance/my-sessions"),
        ("ME", "/attendance/my-summary"),
    ],
)
def test_more_rows_do_not_mean_more_queries(client, db, who, url):
    home = Section(name="HOME", academic_year="2026-27")
    db.add(home)
    db.flush()
    db.add(Student(name="Me", roll_number="ME", email="", section_id=home.id))
    make_user(db, "admin", "pw", "admin")
    make_user(db, "ME", "pw", "student")
    headers = auth_header(client, who, "pw")

    add_rows(db, 0, 2)
    few = count_queries(client, url, headers)
    add_rows(db, 2, 10)
    many = count_queries(client, url, headers)
    assert many == few, f"{url}: {few} queries for 2 rows, {many} for 12"


def test_recognition_loads_all_faces_of_a_section_together(db, monkeypatch):
    monkeypatch.setattr(attendance.face_service, "preprocess_image", lambda img: [])
    section = Section(name="BIG", academic_year="2026-27")
    db.add(section)
    db.flush()
    for i in range(12):
        student = Student(name=f"N{i}", roll_number=f"B{i}", email="", section_id=section.id)
        student.embeddings.append(Embedding(embedding_vector=encode_embedding(np.ones(128, dtype=np.float32))))
        db.add(student)
    db.commit()
    section_id = section.id
    db.expunge_all()

    seen = []

    def on_query(conn, cursor, statement, *args):
        seen.append(statement)

    event.listen(engine, "before_cursor_execute", on_query)
    try:
        attendance.match_faces_in_image(db, np.zeros((10, 10, 3), np.uint8), section_id)
    finally:
        event.remove(engine, "before_cursor_execute", on_query)
    assert len(seen) == 2  # the students, then all their faces
