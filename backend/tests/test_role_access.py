"""Real logins: a teacher sees only their own sections, a student only themselves, an admin everything."""

from datetime import datetime

import cv2
import numpy as np
import pytest

from app.main import app
from app.models.models import (
    AttendanceLog,
    AttendanceRequest,
    AttendanceSession,
    AuditLog,
    FacultySection,
    Section,
    Student,
    TimetableSlot,
)
from tests.conftest import auth_header, make_user

MY_CLASS = "2026-12-20T03:30:00.000Z"
OTHER_CLASS = "2026-12-20T05:30:00.000Z"


@pytest.fixture()
def school(db):
    """Two sections with the same kinds of rows. Everything in the other section says "Other"."""
    started = datetime(2026, 12, 20, 9)
    make_user(db, "boss", "pw", "admin")
    ids = {}
    for name, teacher_name, roll, session_id in (
        ("Mine", "my.teacher", "MY1", MY_CLASS),
        ("Other", "Other.teacher", "Other1", OTHER_CLASS),
    ):
        teacher = make_user(db, teacher_name, "pw", "faculty")
        make_user(db, roll, "pw", "student")
        section = Section(name=f"{name} section", academic_year=f"{name} year")
        db.add(section)
        db.flush()
        student = Student(name=f"{name} Student", roll_number=roll, email=f"{name}@example.com", section_id=section.id)
        db.add(student)
        db.flush()
        request = AttendanceRequest(student_id=student.id, session_id=session_id, request_type="leave", reason=f"{name} reason")
        db.add_all(
            [
                request,
                FacultySection(user_id=teacher.id, section_id=section.id),
                TimetableSlot(section_id=section.id, faculty_id=teacher.id, subject=f"{name} subject",
                              day_of_week="Monday", start_time="09:00", end_time="10:00"),
                AttendanceSession(session_id=session_id, section_id=section.id, subject=f"{name} subject", created_at=started),
                AttendanceLog(student_id=student.id, session_id=session_id, status="Present", confidence_score=0.9, timestamp=started),
                AuditLog(actor_username=teacher_name, action="password_reset", target=f"{name} target"),
            ]
        )
        db.flush()
        ids[name] = {"section": section.id, "student": student.id, "request": request.id}
    db.commit()
    return ids


def _get_urls(section_id, session_id):
    """Every GET route the app has, so a route added later is checked too."""
    for path, methods in app.openapi()["paths"].items():
        if "get" in methods:
            url = path.format(section_id=section_id, session_id=session_id)
            yield url
            yield f"{url}?section_id={section_id}&format=csv"
            yield f"{url}?search=Other&actor=Other&format=csv"


@pytest.mark.parametrize("username", ["my.teacher", "MY1"])
def test_no_route_shows_another_section(client, school, username):
    headers = auth_header(client, username, "pw")
    for url in _get_urls(school["Other"]["section"], OTHER_CLASS):
        res = client.get(url, headers=headers)
        assert res.status_code < 500, url
        assert "Other" not in res.text, url


def test_the_check_above_would_notice_a_leak(client, school):
    headers = auth_header(client, "boss", "pw")
    leaking = {u.split("?")[0] for u in _get_urls(school["Other"]["section"], OTHER_CLASS) if "Other" in client.get(u, headers=headers).text}
    assert {"/students/", "/users/", "/sections/", "/timetable/", "/attendance/sessions", "/attendance/requests"} <= leaking


def test_student_list_by_role(client, school):
    def rolls(username):
        res = client.get("/students/", headers=auth_header(client, username, "pw"))
        return res.status_code, [s["roll_number"] for s in res.json()] if res.status_code == 200 else None

    assert rolls("my.teacher") == (200, ["MY1"])
    assert rolls("boss") == (200, ["MY1", "Other1"])
    assert rolls("MY1") == (403, None)


def test_teacher_without_sections_gets_an_empty_student_list(client, db, school):
    make_user(db, "new.teacher", "pw", "faculty")
    assert client.get("/students/", headers=auth_header(client, "new.teacher", "pw")).json() == []


def test_student_sees_only_their_own_section(client, school):
    headers = auth_header(client, "MY1", "pw")
    assert [s["name"] for s in client.get("/sections/", headers=headers).json()] == ["Mine section"]
    assert client.get(f"/sections/{school['Mine']['section']}", headers=headers).status_code == 200
    assert client.get(f"/sections/{school['Other']['section']}", headers=headers).status_code == 403


ADMIN_ONLY = [
    ("post", "/students/", {"data": {"name": "X", "roll_number": "X1", "section_id": 1}}),
    ("put", "/students/1", {"data": {"name": "X"}}),
    ("delete", "/students/1", {}),
    ("delete", "/students/1/embeddings", {}),
    ("post", "/sections/", {"json": {"name": "X", "academic_year": "1"}}),
    ("put", "/sections/1", {"json": {"name": "X", "academic_year": "1"}}),
    ("delete", "/sections/1", {}),
    ("post", "/users/", {"json": {"username": "x", "password": "pw", "role": "admin"}}),
    ("put", "/users/1/sections", {"json": {"section_ids": []}}),
    ("post", "/users/1/reset-password", {"json": {"new_password": "Hacked-1"}}),
    ("delete", "/users/1", {}),
    ("delete", "/timetable/1", {}),
    ("get", "/audit-logs/", {}),
    ("get", "/users/", {}),
]


@pytest.mark.parametrize("username", ["my.teacher", "MY1"])
def test_admin_routes_refuse_teachers_and_students(client, school, username):
    headers = auth_header(client, username, "pw")
    for method, url, body in ADMIN_ONLY:
        assert getattr(client, method)(url, headers=headers, **body).status_code == 403, f"{method} {url}"


def _png():
    return cv2.imencode(".png", np.zeros((8, 8, 3), dtype=np.uint8))[1].tobytes()


def test_teacher_cannot_write_into_another_teachers_class(client, db, school):
    """The section is the teacher's own, but the class (session_id) is not."""
    headers = auth_header(client, "my.teacher", "pw")
    mine = school["Mine"]
    manual = {"session_id": OTHER_CLASS, "section_id": mine["section"], "student_id": mine["student"], "status": "Present"}
    assert client.post("/attendance/manual", json=manual, headers=headers).status_code == 403
    form = {"section_id": mine["section"], "session_id": OTHER_CLASS}
    files = {"file": ("f.png", _png(), "image/png")}
    assert client.post("/attendance/recognize", data=form, files=files, headers=headers).status_code == 403
    res = client.post(f"/attendance/session/{OTHER_CLASS}/complete", data={"section_id": mine["section"]}, headers=headers)
    assert res.status_code == 403
    assert db.query(AttendanceLog).filter(AttendanceLog.session_id == OTHER_CLASS).count() == 1

    # The same three work in the teacher's own class.
    assert client.post("/attendance/manual", json={**manual, "session_id": MY_CLASS}, headers=headers).status_code == 200


def test_one_mixed_class_shows_each_teacher_only_their_students(client, db, school):
    db.add(AttendanceLog(student_id=school["Mine"]["student"], session_id=OTHER_CLASS, status="Late", confidence_score=1.0))
    db.commit()
    for username, roll in (("my.teacher", "MY1"), ("Other.teacher", "Other1")):
        headers = auth_header(client, username, "pw")
        assert [r["roll_number"] for r in client.get(f"/attendance/logs/{OTHER_CLASS}", headers=headers).json()] == [roll]
        report = client.get(f"/attendance/export/{OTHER_CLASS}", headers=headers).text
        assert len(report.strip().splitlines()) == 2 and roll in report


def test_teacher_cannot_answer_requests_outside_their_sections(client, db, school):
    headers = auth_header(client, "my.teacher", "pw")
    answer = {"status": "Approved"}
    assert client.put(f"/attendance/requests/{school['Other']['request']}", json=answer, headers=headers).status_code == 403

    loose = Student(name="No section", roll_number="LOOSE", section_id=None)
    db.add(loose)
    db.flush()
    request = AttendanceRequest(student_id=loose.id, session_id=MY_CLASS, request_type="leave", reason="r")
    db.add(request)
    db.commit()
    assert client.put(f"/attendance/requests/{request.id}", json=answer, headers=headers).status_code == 403
    assert client.put(f"/attendance/requests/{request.id}", json=answer, headers=auth_header(client, "boss", "pw")).status_code == 200


def test_student_cannot_ask_about_another_sections_class(client, db, school):
    body = {"session_id": OTHER_CLASS, "request_type": "correction", "reason": "I was there"}
    assert client.post("/attendance/requests", json=body, headers=auth_header(client, "MY1", "pw")).status_code == 400
    assert db.query(AttendanceRequest).filter(AttendanceRequest.reason == "I was there").count() == 0
