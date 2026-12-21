"""Attendance routes are for Faculty and Admin only; there is no username-only password reset."""

import cv2
import numpy as np

from app.api import attendance
from app.models.models import AttendanceLog, Embedding, FacultySection, Section, Student, User
from app.services.embeddings import encode_embedding
from tests.conftest import auth_header, make_user


def _assign_faculty_section(db, section_id, username="teacher"):
    faculty = db.query(User).filter(User.username == username).first()
    db.add(FacultySection(user_id=faculty.id, section_id=section_id))
    db.commit()


def _student_headers(client, db):
    make_user(db, "CS24201", "stu-pass", "student")
    return auth_header(client, "CS24201", "stu-pass")


def test_students_cannot_use_faculty_attendance_routes(client, db):
    headers = _student_headers(client, db)

    assert client.get("/attendance/logs/s1", headers=headers).status_code == 403
    assert client.get("/attendance/export/s1", headers=headers).status_code == 403
    assert client.post("/attendance/session/s1/complete", data={"section_id": 1}, headers=headers).status_code == 403
    res = client.post(
        "/attendance/recognize",
        data={"section_id": 1, "session_id": "s1"},
        files={"file": ("frame.jpg", b"not-an-image", "image/jpeg")},
        headers=headers,
    )
    assert res.status_code == 403


def test_faculty_can_read_session_logs(client, faculty_headers):
    assert client.get("/attendance/logs/s1", headers=faculty_headers).status_code == 200


def test_forgot_password_by_username_is_removed(client, db):
    make_user(db, "admin", "admin-pass", "admin")
    res = client.post("/auth/forgot-password", json={"username": "admin", "new_password": "hacked1"})
    assert res.status_code in (404, 405)


def test_recognize_rejects_unreadable_image(client, db, faculty_headers):
    _assign_faculty_section(db, 1)
    res = client.post(
        "/attendance/recognize",
        data={"section_id": 1, "session_id": "s1"},
        files={"file": ("frame.jpg", b"not-an-image", "image/jpeg")},
        headers=faculty_headers,
    )
    assert res.status_code == 400


def test_recognize_marks_each_student_once(client, db, faculty_headers, monkeypatch):
    section = Section(name="IT-A", academic_year="2025-26")
    db.add(section)
    db.commit()
    _assign_faculty_section(db, section.id)
    student = Student(name="Asha", roll_number="R1", section_id=section.id)
    db.add(student)
    db.commit()
    enrolled = np.array([1, 0, 0], dtype=np.float32)
    db.add(Embedding(student_id=student.id, embedding_vector=encode_embedding(enrolled)))
    db.commit()

    # Two detected faces that both resemble the same student, plus one stranger.
    fake_faces = [{"face_img": i, "box": (i * 10, 0, 40, 40)} for i in range(3)]
    fake_vectors = [np.array(v, dtype=np.float32) / np.linalg.norm(v) for v in ([1, 0.1, 0], [1, 0.5, 0], [0, 0, 1])]
    monkeypatch.setattr(attendance.face_service, "preprocess_image", lambda img: fake_faces)
    monkeypatch.setattr(attendance.face_service, "generate_embedding", lambda face: fake_vectors[face])

    png = cv2.imencode(".png", np.zeros((8, 8, 3), dtype=np.uint8))[1].tobytes()
    for _ in range(2):  # the same frame twice: still one log row
        res = client.post(
            "/attendance/recognize",
            data={"section_id": section.id, "session_id": "s1"},
            files={"file": ("frame.png", png, "image/png")},
            headers=faculty_headers,
        )
        assert res.status_code == 200

    statuses = [face["status"] for face in res.json()["faces"]]
    assert statuses == ["Identified", "Unknown", "Unknown"]
    assert db.query(AttendanceLog).filter(AttendanceLog.session_id == "s1").count() == 1


def test_faculty_with_zero_assigned_sections_gets_empty_set_not_unrestricted(db):
    from app.api.deps import get_faculty_assigned_section_ids

    faculty = make_user(db, "fac_unassigned", "fac-pass", "faculty")
    assigned = get_faculty_assigned_section_ids(db, faculty)
    assert assigned == set()
    assert assigned is not None
