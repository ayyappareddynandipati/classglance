"""Faces that score just under the match limit are offered to the teacher, never marked automatically."""

import base64

import cv2
import numpy as np
import pytest

from app.api import attendance
from app.models.models import AttendanceLog, Embedding, FacultySection, Section, Student, User
from app.services.embeddings import assign_matches, encode_embedding, suggest_matches

PNG = cv2.imencode(".png", np.full((200, 300, 3), 127, dtype=np.uint8))[1].tobytes()


def _scoring(score, axis=0):
    """A unit vector whose similarity to the student on `axis` is `score` (and 0 to the others)."""
    vector = np.zeros(8, dtype=np.float32)
    vector[axis], vector[7] = score, np.sqrt(1 - score**2)
    return vector


STUDENTS = np.eye(8, dtype=np.float32)[:2]


def _suggest(faces, thresholds=None):
    limits = thresholds or [0.363] * len(faces)
    matches = assign_matches(faces, STUDENTS, [10, 20], face_thresholds=limits)
    return suggest_matches(faces, STUDENTS, [10, 20], matches, lowest=0.3)


def test_near_miss_is_suggested_and_low_score_is_not():
    assert _suggest([_scoring(0.33), _scoring(0.25, axis=1)]) == [10, None]


def test_matched_face_and_its_student_are_not_suggested():
    assert _suggest([_scoring(0.9), _scoring(0.34)]) == [None, None]


def test_student_is_suggested_for_only_the_closest_face():
    assert _suggest([_scoring(0.31), _scoring(0.35)]) == [None, 10]


def test_small_face_below_its_stricter_limit_is_suggested():
    assert _suggest([_scoring(0.45)], thresholds=[0.5]) == [10]


def test_nothing_to_suggest_without_enrolled_students_or_a_usable_face():
    assert suggest_matches([_scoring(0.9)], None, [], [(None, 0.0)]) == [None]
    assert _suggest([None]) == [None]


@pytest.fixture
def recognize(client, db, faculty_headers, monkeypatch):
    section = Section(name="IT-A", academic_year="2025-26")
    db.add(section)
    db.commit()
    faculty = db.query(User).filter(User.username == "teacher").one()
    db.add(FacultySection(user_id=faculty.id, section_id=section.id))
    student = Student(name="Asha", roll_number="R1", section_id=section.id)
    db.add(student)
    db.commit()
    db.add(Embedding(student_id=student.id, embedding_vector=encode_embedding(STUDENTS[0])))
    db.commit()
    monkeypatch.setattr(
        attendance.face_service, "preprocess_image", lambda img: [{"face_img": 0, "box": (20, 30, 80, 90)}]
    )
    monkeypatch.setattr(attendance.face_service, "generate_embedding", lambda face: _scoring(0.33))

    def send(**extra):
        res = client.post(
            "/attendance/recognize",
            data={"section_id": section.id, "session_id": "s1", **extra},
            files={"file": ("frame.png", PNG, "image/png")},
            headers=faculty_headers,
        )
        assert res.status_code == 200
        return res.json()["faces"][0]

    send.student, send.section = student, section
    return send


def test_unsure_face_is_offered_with_its_picture_and_marks_nobody(recognize, db):
    face = recognize()
    assert face["status"] == "Unknown"
    suggestion = face["suggestion"]
    assert suggestion["student"] == {"id": recognize.student.id, "name": "Asha", "roll_number": "R1"}
    kind, data = suggestion["photo"].split(",", 1)
    assert kind == "data:image/jpeg;base64"
    assert cv2.imdecode(np.frombuffer(base64.b64decode(data), np.uint8), cv2.IMREAD_COLOR) is not None
    assert db.query(AttendanceLog).count() == 0


def test_student_already_marked_is_not_offered_again(recognize, client, faculty_headers):
    res = client.post(
        "/attendance/manual",
        json={
            "session_id": "s1",
            "section_id": recognize.section.id,
            "student_id": recognize.student.id,
            "status": "Present",
        },
        headers=faculty_headers,
    )
    assert res.status_code == 200
    assert recognize()["suggestion"] is None


def test_unsure_face_is_not_offered_until_liveness_passes(recognize, monkeypatch):
    monkeypatch.setattr(attendance.liveness_verifier, "check_liveness", lambda *a: [False])
    assert recognize(require_liveness="true")["suggestion"] is None
    monkeypatch.setattr(attendance.liveness_verifier, "check_liveness", lambda *a: [True])
    assert recognize(require_liveness="true")["suggestion"] is not None
