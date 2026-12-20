"""Live demo: read-only demo users, demo login, refresh and the no-save recognition preview."""

import secrets

from app.core.security import create_access_token, get_password_hash
from app.models.models import PasswordResetOTP, User
from tests.conftest import login, make_user

READ_ONLY_BODY = {"detail": "This is a read-only demo. Changes are turned off.", "readOnly": True}


def make_demo_user(db, username, role, email=None):
    user = User(
        username=username,
        hashed_password=get_password_hash(secrets.token_urlsafe(16)),
        role=role,
        email=email,
        first_login=0,
        is_demo=1,
    )
    db.add(user)
    db.commit()
    return user


def demo_headers(username, role):
    token = create_access_token(data={"sub": username, "role": role})
    return {"Authorization": f"Bearer {token}"}


def test_demo_user_can_read(client, db):
    make_demo_user(db, "demo_admin", "admin")
    res = client.get("/sections/", headers=demo_headers("demo_admin", "admin"))
    assert res.status_code == 200


def test_demo_user_write_is_refused(client, db):
    make_demo_user(db, "demo_admin", "admin")
    res = client.post(
        "/sections/", json={"academic_year": "3rd Year"}, headers=demo_headers("demo_admin", "admin")
    )
    assert res.status_code == 403
    assert res.json() == READ_ONLY_BODY


def test_demo_user_cannot_change_password(client, db):
    make_demo_user(db, "demo_faculty", "faculty")
    res = client.post(
        "/users/change-password",
        json={"old_password": "x", "new_password": "something-new-1"},
        headers=demo_headers("demo_faculty", "faculty"),
    )
    assert res.status_code == 403
    assert res.json() == READ_ONLY_BODY


def test_real_admin_can_still_write(client, db, admin_headers):
    res = client.post("/sections/", json={"academic_year": "3rd Year", "branch": "CSE"}, headers=admin_headers)
    assert res.status_code != 403


def test_demo_user_cannot_request_otp(client, db):
    make_demo_user(db, "demo_admin", "admin", email="demo@example.com")
    unknown = client.post("/auth/request-otp", json={"username": "nobody", "email": "demo@example.com"})
    res = client.post("/auth/request-otp", json={"username": "demo_admin", "email": "demo@example.com"})
    assert res.status_code == unknown.status_code == 200
    assert res.json() == unknown.json()
    assert db.query(PasswordResetOTP).count() == 0


def test_demo_user_cannot_log_in_with_password(client, db):
    user = make_demo_user(db, "demo_admin", "admin")
    user.hashed_password = get_password_hash("known-pass")
    db.commit()
    assert login(client, "demo_admin", "known-pass").status_code == 401
    make_user(db, "real", "real-pass", "admin")
    assert login(client, "real", "real-pass").status_code == 200


# --- Demo login and refresh -------------------------------------------------

import numpy as np  # noqa: E402
import pytest  # noqa: E402

from app.core import config  # noqa: E402
from app.demo import seed  # noqa: E402

FAKE_VECTORS = [np.ones(128, dtype=np.float32) * i for i in range(1, 6)]


@pytest.fixture()
def demo_on(monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_MODE", True)


@pytest.fixture()
def seeded(db):
    from datetime import date

    seed.refresh_demo_data(db, date(2026, 12, 21), face_vectors=FAKE_VECTORS)


def test_demo_login_404_when_off(client, db, seeded):
    assert client.post("/auth/demo-login").status_code == 404


def test_demo_login_503_when_not_seeded(client, db, demo_on):
    res = client.post("/auth/demo-login")
    assert res.status_code == 503
    assert res.json() == {"detail": "Demo data is not set up yet"}


def test_demo_login_returns_three_sessions(client, db, demo_on, seeded):
    res = client.post("/auth/demo-login")
    assert res.status_code == 200
    sessions = res.json()["sessions"]
    assert set(sessions) == {"admin", "faculty", "student"}
    assert sessions["faculty"]["full_name"] == "Dr. Rajesh Sharma"
    assert sessions["student"]["username"] == "DEMO001"
    for role, s in sessions.items():
        assert s["role"] == role and s["token_type"] == "bearer"
        headers = {"Authorization": f"Bearer {s['access_token']}"}
        assert client.get("/sections/", headers=headers).status_code == 200


def test_refresh_404_without_key(client, db, monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_REFRESH_KEY", None)
    monkeypatch.setattr(config.settings, "CRON_SECRET", None, raising=False)
    assert client.post("/demo/refresh", headers={"X-Demo-Key": "x"}).status_code == 404


def test_refresh_401_wrong_key(client, db, monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_REFRESH_KEY", "right-key")
    assert client.post("/demo/refresh", headers={"X-Demo-Key": "wrong"}).status_code == 401
    assert client.post("/demo/refresh").status_code == 401


def test_refresh_ok_with_key(client, db, monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_REFRESH_KEY", "right-key")
    monkeypatch.setattr(seed, "load_demo_face_vectors", lambda: FAKE_VECTORS)
    res = client.post("/demo/refresh", headers={"X-Demo-Key": "right-key"})
    assert res.status_code == 200
    body = res.json()
    assert body["message"] == "Demo data refreshed"
    assert body["students"] == 5
    assert db.query(User).filter(User.is_demo == 1).count() == 3


def test_refresh_accepts_bearer_cron_secret(client, db, monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_REFRESH_KEY", None)
    monkeypatch.setattr(config.settings, "CRON_SECRET", "cron-secret")
    monkeypatch.setattr(seed, "load_demo_face_vectors", lambda: FAKE_VECTORS)
    res = client.post("/demo/refresh", headers={"Authorization": "Bearer cron-secret"})
    assert res.status_code == 200
    # The old header keeps working with the same secret.
    assert client.post("/demo/refresh", headers={"X-Demo-Key": "cron-secret"}).status_code == 200


def test_refresh_rejects_wrong_or_malformed_bearer(client, db, monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_REFRESH_KEY", None)
    monkeypatch.setattr(config.settings, "CRON_SECRET", "cron-secret")
    for header in ("Bearer wrong", "cron-secret", "Basic cron-secret", "Bearer ", "Bearer cron-secret extra"):
        assert client.post("/demo/refresh", headers={"Authorization": header}).status_code == 401, header


def test_refresh_off_when_no_secret_is_set(client, db, monkeypatch):
    monkeypatch.setattr(config.settings, "DEMO_REFRESH_KEY", None)
    monkeypatch.setattr(config.settings, "CRON_SECRET", None)
    assert client.post("/demo/refresh", headers={"Authorization": "Bearer x"}).status_code == 404


# --- No-save recognition preview ---------------------------------------------

import cv2  # noqa: E402

from app.api import attendance  # noqa: E402
from app.models.models import AttendanceLog, AttendanceSession  # noqa: E402

ONE_HOT = [np.eye(128, dtype=np.float32)[i] for i in range(5)]
PNG = cv2.imencode(".png", np.zeros((8, 8, 3), dtype=np.uint8))[1].tobytes()


def _preview(client, headers, data=PNG):
    return client.post("/attendance/demo-preview", files={"file": ("p.png", data, "image/png")}, headers=headers)


def test_preview_404_when_off(client, db, faculty_headers):
    assert _preview(client, faculty_headers).status_code == 404


def test_preview_allowed_for_demo_faculty_and_writes_nothing(client, db, demo_on, monkeypatch):
    from datetime import date

    seed.refresh_demo_data(db, date(2026, 12, 21), face_vectors=ONE_HOT)
    sessions_before = db.query(AttendanceSession).count()
    logs_before = db.query(AttendanceLog).count()

    fake_faces = [{"face_img": 0, "box": (0, 0, 100, 100)}, {"face_img": 1, "box": (200, 0, 100, 100)}]
    vectors = [ONE_HOT[2], np.eye(128, dtype=np.float32)[100]]  # DEMO003, then a stranger
    monkeypatch.setattr(attendance.face_service, "preprocess_image", lambda img: fake_faces)
    monkeypatch.setattr(attendance.face_service, "generate_embedding", lambda face: vectors[face])

    res = _preview(client, demo_headers("demo_faculty", "faculty"))
    assert res.status_code == 200
    body = res.json()
    assert body["preview"] is True
    assert [f["status"] for f in body["faces"]] == ["Identified", "Unknown"]
    assert body["faces"][0]["roll_number"] == "DEMO003"
    assert db.query(AttendanceSession).count() == sessions_before
    assert db.query(AttendanceLog).count() == logs_before


def test_preview_bad_image_400(client, db, demo_on, seeded):
    res = _preview(client, demo_headers("demo_faculty", "faculty"), data=b"not an image")
    assert res.status_code == 400


def test_preview_refused_for_students(client, db, demo_on, seeded):
    assert _preview(client, demo_headers("DEMO001", "student")).status_code == 403


# --- Final review fixes --------------------------------------------------------


def test_demo_student_dashboard_works(client, db, demo_on, seeded):
    token = client.post("/auth/demo-login").json()["sessions"]["student"]["access_token"]
    res = client.get("/attendance/my-logs", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert len(res.json()) > 0


def test_preview_rejects_huge_upload(client, db, demo_on, seeded):
    big = b"\xff" * (10 * 1024 * 1024 + 1)
    res = _preview(client, demo_headers("demo_faculty", "faculty"), data=big)
    assert res.status_code == 413


def test_preview_downscales_large_photos(client, db, demo_on, seeded, monkeypatch):
    seen = []
    monkeypatch.setattr(attendance.face_service, "preprocess_image", lambda img: seen.append(img.shape) or [])
    big = cv2.imencode(".jpg", np.zeros((3000, 4000, 3), dtype=np.uint8))[1].tobytes()
    assert _preview(client, demo_headers("demo_faculty", "faculty"), data=big).status_code == 200
    assert max(seen[0][:2]) == 2560


def test_demo_login_token_lasts_a_day(client, db, demo_on, seeded):
    import time

    from jose import jwt

    token = client.post("/auth/demo-login").json()["sessions"]["admin"]["access_token"]
    claims = jwt.decode(token, config.settings.SECRET_KEY, algorithms=[config.settings.ALGORITHM])
    assert claims["exp"] - time.time() > 23 * 3600
