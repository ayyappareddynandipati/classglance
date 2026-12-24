"""One camera picture is checked before automatic enrolment keeps it. Nothing is stored."""

import cv2
import numpy as np
import pytest

from app.api import students
from app.models.models import Embedding

PNG = cv2.imencode(".png", np.zeros((10, 10, 3), dtype=np.uint8))[1].tobytes()


def face(width=160, score=0.95, turn=0.0):
    return {"face_img": None, "box": (0, 0, width, width), "score": score, "turn": turn}


def check(client, headers, content=PNG):
    return client.post("/students/face-check", files={"file": ("frame.jpg", content, "image/jpeg")}, headers=headers)


@pytest.mark.parametrize(
    "faces, status",
    [
        ([], "no_face"),
        ([face()], "ok"),
        ([face(), face(width=120)], "many_faces"),
        ([face(), face(width=40)], "ok"),  # someone small, far behind the student
        ([face(width=60)], "too_far"),
        ([face(score=0.75)], "not_clear"),
    ],
)
def test_says_if_the_picture_is_good_enough(client, db, admin_headers, monkeypatch, faces, status):
    monkeypatch.setattr(students.face_service, "preprocess_image", lambda img: faces)
    res = check(client, admin_headers)
    assert res.status_code == 200
    assert res.json()["status"] == status
    assert db.query(Embedding).count() == 0


def test_returns_how_far_the_head_is_turned(client, admin_headers, monkeypatch):
    monkeypatch.setattr(students.face_service, "preprocess_image", lambda img: [face(turn=-0.31)])
    assert check(client, admin_headers).json() == {"status": "ok", "turn": -0.31}


def test_broken_picture_is_not_a_face(client, admin_headers):
    assert check(client, admin_headers, b"not-an-image").json()["status"] == "no_face"


def test_only_an_admin_can_check(client, faculty_headers):
    assert check(client, faculty_headers).status_code == 403
