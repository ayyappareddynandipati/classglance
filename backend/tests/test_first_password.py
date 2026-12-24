"""A first password opens nothing except the change-password route, and weak replacements are refused."""

import re
from datetime import timedelta

import pytest

from app.api.auth import _hash_otp
from app.main import app
from app.models.models import PasswordResetOTP, Student, User, now_ist
from tests.conftest import auth_header, login, make_user

BLOCKED = {"detail": "Change your first password before you continue.", "passwordChangeRequired": True}
# Routes that work without signing in (the login page, health checks, the scheduler's demo refresh).
PUBLIC = {
    "/", "/health", "/health/db", "/demo/refresh",
    "/auth/token", "/auth/demo-login", "/auth/request-otp", "/auth/reset-password-otp",
}
CHANGE = "/users/change-password"
FIRST = "First-Pass-1"
GOOD = "My-own-pass-9"
WEAK = ["Faculty@123", "faculty@123", " Faculty@123 ", "admin123", "Admin123", "abc", ""]


def all_routes():
    return [(method.upper(), path) for path, ops in app.openapi()["paths"].items() for method in ops]


def change(client, headers, new, old=FIRST):
    return client.post(CHANGE, json={"old_password": old, "new_password": new}, headers=headers)


@pytest.mark.parametrize("role", ["faculty", "student", "admin"])
def test_first_password_is_refused_by_every_other_route(client, db, role):
    make_user(db, "newbie", FIRST, role, first_login=1)
    headers = auth_header(client, "newbie", FIRST)
    protected = [(m, p) for m, p in all_routes() if p not in PUBLIC and p != CHANGE]
    assert len(protected) > 30

    for method, path in protected:
        res = client.request(method, re.sub(r"\{[^}]+\}", "1", path), headers=headers)
        assert (res.status_code, res.json()) == (403, BLOCKED), f"{method} {path}"


@pytest.mark.parametrize("role,page_call", [("faculty", "/sections/"), ("student", "/attendance/my-summary")])
def test_changing_the_first_password_opens_the_app(client, db, role, page_call):
    user = make_user(db, "newbie", FIRST, role, first_login=1)
    if role == "student":
        db.add(Student(name="New", roll_number="newbie", user_id=user.id))
        db.commit()
    headers = auth_header(client, "newbie", FIRST)
    assert client.get(page_call, headers=headers).json() == BLOCKED

    assert change(client, headers, GOOD).status_code == 200

    assert login(client, "newbie", GOOD).json()["first_login"] is False
    assert client.get(page_call, headers=auth_header(client, "newbie", GOOD)).status_code == 200


@pytest.mark.parametrize("new", WEAK)
def test_known_or_short_passwords_are_refused(client, db, new):
    make_user(db, "newbie", FIRST, "faculty", first_login=1)
    headers = auth_header(client, "newbie", FIRST)

    assert change(client, headers, new).status_code == 400
    assert client.get("/sections/", headers=headers).json() == BLOCKED


def test_old_password_is_refused(client, db):
    make_user(db, "newbie", FIRST, "faculty", first_login=1)
    res = change(client, auth_header(client, "newbie", FIRST), FIRST)
    assert res.status_code == 400
    assert "different" in res.json()["detail"]


@pytest.mark.parametrize("new", ["CS24001", "cs24001"])
def test_roll_number_is_refused(client, db, new):
    make_user(db, "CS24001", FIRST, "student", first_login=1)
    res = change(client, auth_header(client, "CS24001", FIRST), new)
    assert res.status_code == 400
    assert "roll number" in res.json()["detail"]


def test_roll_number_is_refused_when_it_differs_from_the_username(client, db):
    user = make_user(db, "oldname", FIRST, "student", first_login=1)
    db.add(Student(name="New", roll_number="CS24099", user_id=user.id))
    db.commit()
    assert change(client, auth_header(client, "oldname", FIRST), "CS24099").status_code == 400


def test_the_same_rules_hold_for_a_later_change(client, db):
    make_user(db, "teacher", FIRST, "faculty")
    headers = auth_header(client, "teacher", FIRST)
    assert change(client, headers, "Faculty@123").status_code == 400
    assert change(client, headers, GOOD).status_code == 200


def test_forgot_password_is_not_a_way_around_the_rules(client, db):
    user = make_user(db, "CS24001", FIRST, "student", first_login=1)
    db.add(PasswordResetOTP(user_id=user.id, otp_hash=_hash_otp("123456"), expires_at=now_ist() + timedelta(minutes=5)))
    db.commit()

    def reset(new):
        body = {"username": "CS24001", "otp": "123456", "new_password": new}
        return client.post("/auth/reset-password-otp", json=body)

    for new in ("Faculty@123", "admin123", "CS24001", FIRST):
        assert reset(new).status_code == 400
    assert login(client, "CS24001", FIRST).json()["first_login"] is True
    assert reset(GOOD).status_code == 200
    assert login(client, "CS24001", GOOD).json()["first_login"] is False


def test_admin123_is_refused_for_a_new_admin(client, db, admin_headers):
    body = {"username": "boss", "password": "admin123", "role": "admin"}
    assert client.post("/users/", json=body, headers=admin_headers).status_code == 400
    assert client.post("/users/", json={**body, "password": "Str0ng-Pass"}, headers=admin_headers).status_code == 200


def test_admin123_is_refused_in_an_import(client, db, admin_headers):
    rows = b"username,password,role\nboss,admin123,admin\nboss2,Str0ng-Pass,admin\n"
    res = client.post("/users/import", files={"file": ("users.csv", rows, "text/csv")}, headers=admin_headers).json()
    assert [u["username"] for u in res["created"]] == ["boss2"]
    assert "boss" in res["errors"][0]


@pytest.mark.parametrize("force", [True, False])
def test_admin123_is_refused_when_resetting_another_admin(client, db, admin_headers, force):
    boss = make_user(db, "boss", FIRST, "admin")
    body = {"new_password": "admin123", "force_first_login": force}
    assert client.post(f"/users/{boss.id}/reset-password", json=body, headers=admin_headers).status_code == 400
    assert login(client, "boss", FIRST).status_code == 200


def test_teacher_can_get_the_shared_first_password_only_if_it_must_be_changed(client, db, admin_headers):
    teacher = make_user(db, "teacher", FIRST, "faculty")
    url = f"/users/{teacher.id}/reset-password"

    body = {"new_password": "Faculty@123", "force_first_login": False}
    assert client.post(url, json=body, headers=admin_headers).status_code == 400

    old_headers = auth_header(client, "teacher", FIRST)
    assert client.post(url, json={"new_password": "Faculty@123"}, headers=admin_headers).status_code == 200
    # A teacher who was signed in during the reset is blocked too.
    assert client.get("/sections/", headers=old_headers).json() == BLOCKED


def test_new_teacher_and_student_accounts_start_blocked(client, db, admin_headers):
    body = {"username": "t1", "password": "Faculty@123", "role": "faculty"}
    assert client.post("/users/", json=body, headers=admin_headers).status_code == 200
    section = client.post("/sections/", json={"academic_year": "3rd Year", "branch": "CSE", "section_code": "A"}, headers=admin_headers)
    data = {"name": "Stu", "roll_number": "S1", "email": "", "section_id": section.json()["id"]}
    assert client.post("/students/", data=data, headers=admin_headers).status_code == 200

    db.expire_all()
    assert {u.username: u.first_login for u in db.query(User).filter(User.username.in_(["t1", "S1"]))} == {"t1": 1, "S1": 1}
    for name, password in (("t1", "Faculty@123"), ("S1", "S1")):
        assert client.get("/sections/", headers=auth_header(client, name, password)).json() == BLOCKED
