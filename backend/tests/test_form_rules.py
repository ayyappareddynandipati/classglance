"""The server refuses the same wrong form data as the screens do, with a message that says what to do."""

from datetime import timedelta

import pytest
from sqlalchemy import text

from app.api import sections
from app.models.models import (
    AttendanceLog,
    AttendanceRequest,
    AttendanceSession,
    Section,
    Student,
    TimetableSlot,
    User,
    now_ist,
)
from tests.conftest import auth_header, make_user


@pytest.fixture()
def section(db):
    row = Section(name="CSE - A", academic_year="3rd Year")
    db.add(row)
    db.commit()
    return row


def _student(client, headers, section, **changes):
    data = {"name": "Asha", "roll_number": "CS1", "email": "", "section_id": section.id, **changes}
    return client.post("/students/", data=data, headers=headers)


# --- Students ---------------------------------------------------------------


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"name": "   "}, "Student name is required"),
        ({"roll_number": "   "}, "Roll number is required"),
        ({"email": "asha@college"}, "Enter a valid email address, like name@college.edu"),
    ],
)
def test_wrong_student_data_is_refused(client, db, admin_headers, section, changes, message):
    res = _student(client, admin_headers, section, **changes)
    assert (res.status_code, res.json()["detail"]) == (400, message)
    assert db.query(Student).count() == 0

    assert _student(client, admin_headers, section).status_code == 200
    student_id = db.query(Student.id).scalar()
    res = client.put(f"/students/{student_id}", data=changes, headers=admin_headers)
    assert (res.status_code, res.json()["detail"]) == (400, message)
    db.expire_all()
    assert (db.query(Student).one().name, db.query(Student).one().roll_number) == ("Asha", "CS1")


def test_roll_number_is_unique_whatever_the_letter_size(client, admin_headers, section):
    assert _student(client, admin_headers, section).status_code == 200
    again = _student(client, admin_headers, section, roll_number=" cs1 ")
    assert (again.status_code, again.json()["detail"]) == (400, "Student with this roll number already exists")
    rows = b"name,roll_number,section\nAsha,cs1,CSE - A\n"
    res = client.post("/students/import", files={"file": ("s.csv", rows, "text/csv")}, headers=admin_headers).json()
    assert res["errors"] == ["Row 2 (cs1): already exists"]


def test_edit_cannot_take_a_used_roll_number_or_username(client, db, admin_headers, section):
    _student(client, admin_headers, section)
    second = _student(client, admin_headers, section, roll_number="CS2").json()["id"]
    make_user(db, "prof.iyer", "pw", "faculty")
    for roll, message in (
        ("cs1", "Student with this roll number already exists"),
        ("Prof.Iyer", "User account with this roll number already exists"),
    ):
        res = client.put(f"/students/{second}", data={"roll_number": roll}, headers=admin_headers)
        assert (res.status_code, res.json()["detail"]) == (400, message)
    # Changing only the letter size of the own roll number is fine, and the login follows.
    assert client.put(f"/students/{second}", data={"roll_number": " cs2 "}, headers=admin_headers).status_code == 200
    assert db.query(User).filter(User.username == "cs2").count() == 1


# --- Sections ---------------------------------------------------------------


def test_section_needs_a_year_and_a_new_name(client, admin_headers, section):
    def save(body, section_id=None):
        call = client.put if section_id else client.post
        res = call(f"/sections/{section_id or ''}", json=body, headers=admin_headers)
        return res.status_code, res.json().get("detail")

    no_year = (400, "Year is required")
    taken = (400, "Section with this name already exists")
    assert save({"name": "New", "academic_year": "  "}) == no_year
    assert save({"name": "New", "academic_year": ""}, section.id) == no_year
    assert save({"name": "cse - a", "academic_year": "3rd Year"}) == taken
    assert save({"name": "CSE - B", "academic_year": "3rd Year"})[0] == 200
    assert save({"name": "cse - b", "academic_year": "3rd Year"}, section.id) == taken
    assert save({"name": "cse - a", "academic_year": "3rd Year"}, section.id)[0] == 200


# --- Faculty ----------------------------------------------------------------


def test_wrong_faculty_data_is_refused(client, db, admin_headers):
    good = {"username": "a.rao", "password": "First-1", "role": "faculty"}

    def save(**changes):
        res = client.post("/users/", json={**good, **changes}, headers=admin_headers)
        return res.status_code, res.json().get("detail")

    assert save(email="rao@college") == (400, "Enter a valid email address, like name@college.edu")
    assert save(role="principal") == (400, "Role must be faculty or admin")
    assert save(role="student") == (400, "Role must be faculty or admin")
    assert save(password="   ") == (400, "Password is required")
    assert db.query(User).count() == 1
    assert save(email="rao@college.edu")[0] == 200


# --- Timetable --------------------------------------------------------------


def test_timetable_slot_times_and_clashes(client, db, admin_headers, section):
    other = Section(name="CSE - B", academic_year="3rd Year")
    db.add(other)
    db.commit()
    iyer = make_user(db, "prof_iyer", "pw", "faculty")
    slot = {"section_id": section.id, "faculty_id": iyer.id, "subject": "DS", "day_of_week": "Monday",
            "start_time": "9:00", "end_time": "10:00"}

    def save(**changes):
        res = client.post("/timetable/", json={**slot, **changes}, headers=admin_headers)
        return res.status_code, res.json().get("detail")

    assert save(start_time="") == (400, "Enter the start and end time, like 09:00")
    assert save(end_time="25:00") == (400, "Enter the start and end time, like 09:00")
    assert save(end_time="08:00") == (400, "The end time must be after the start time")
    assert save()[0] == 200
    assert client.get("/timetable/", headers=admin_headers).json()[0]["start_time"] == "09:00"
    assert save() == (400, "This time clashes with CSE - A DS on Monday 09:00-10:00")
    assert save(section_id=other.id, start_time="09:30", end_time="10:30") == (
        400, "This time clashes: prof_iyer already teaches CSE - A DS on Monday 09:00-10:00",
    )
    assert save(start_time="10:00", end_time="11:00")[0] == 200
    assert save(section_id=other.id, faculty_id=None)[0] == 200


# --- Leave and correction ---------------------------------------------------


@pytest.fixture()
def student(client, db, section):
    make_user(db, "CS1", "pw", "student")
    row = Student(name="Asha", roll_number="CS1", section_id=section.id)
    db.add(row)
    db.add(AttendanceSession(session_id="2026-12-20T03:30:00.000Z", section_id=section.id, subject="DBMS",
                             created_at=now_ist() - timedelta(days=2)))
    db.commit()
    return auth_header(client, "CS1", "pw")


def _day(days):
    return (now_ist() + timedelta(days=days)).strftime("%Y-%m-%d")


def _ask(client, headers, **changes):
    body = {"session_id": "2026-12-20T03:30:00.000Z", "request_type": "correction", "reason": "I was there", **changes}
    res = client.post("/attendance/requests", json=body, headers=headers)
    return res.status_code, res.json().get("detail")


def test_correction_is_only_for_a_class_that_took_place(client, student):
    pick = (400, "Choose one of your past classes for a correction")
    assert _ask(client, student, session_id=_day(1)) == pick
    assert _ask(client, student, session_id=_day(-1)) == pick
    assert _ask(client, student, session_id="made-up") == pick
    assert _ask(client, student)[0] == 200


def test_leave_is_for_a_date_or_an_own_class(client, student):
    for days in (0, 5, -5):
        assert _ask(client, student, session_id=_day(days), request_type="leave")[0] == 200
    assert _ask(client, student, request_type="leave")[0] == 200
    for wrong in ("made-up", "2026-02-31"):
        assert _ask(client, student, session_id=wrong, request_type="leave") == (400, "Choose the date of your leave")


def test_request_needs_a_reason_and_is_sent_once(client, db, student):
    assert _ask(client, student, reason="   ") == (400, "Write a reason for your request")
    assert _ask(client, student)[0] == 200
    assert _ask(client, student) == (400, "You already sent this request. Please wait for your teacher's answer.")
    db.query(AttendanceRequest).update({"status": "Rejected"})
    db.commit()
    assert _ask(client, student)[0] == 200


def test_an_answered_request_cannot_be_answered_again(client, db, admin_headers, student):
    _ask(client, student)
    url = f"/attendance/requests/{db.query(AttendanceRequest.id).scalar()}"
    assert client.put(url, json={"status": "Approved"}, headers=admin_headers).status_code == 200
    again = client.put(url, json={"status": "Rejected"}, headers=admin_headers)
    assert (again.status_code, again.json()["detail"]) == (400, "This request was already approved. Refresh the page.")
    assert db.query(AttendanceLog).one().status == "Present"


def test_a_leave_day_is_not_offered_as_a_class(client, db, admin_headers, student):
    _ask(client, student, session_id=_day(3), request_type="leave")
    url = f"/attendance/requests/{db.query(AttendanceRequest.id).scalar()}"
    assert client.put(url, json={"status": "Approved"}, headers=admin_headers).status_code == 200
    sessions = client.get("/attendance/my-sessions", headers=student).json()
    assert [s["session_id"] for s in sessions] == ["2026-12-20T03:30:00.000Z"]


# --- Filters ----------------------------------------------------------------


def test_start_date_after_end_date_is_refused(client, db, admin_headers, section, student):
    wrong = "start_date=2026-12-24&end_date=2026-12-01"
    for url, headers in (
        ("/attendance/sessions", admin_headers),
        (f"/attendance/register?section_id={section.id}", admin_headers),
        ("/audit-logs/", admin_headers),
        ("/attendance/my-logs", student),
    ):
        res = client.get(f"{url}{'&' if '?' in url else '?'}{wrong}", headers=headers)
        assert (res.status_code, res.json()["detail"]) == (400, "The start date must be on or before the end date."), url


# --- Deleting (the live Postgres checks links between tables; SQLite only when asked to) ------------


def test_deleting_a_teacher_or_section_keeps_past_classes(client, db, admin_headers, section):
    db.execute(text("PRAGMA foreign_keys=ON"))
    try:
        teacher = make_user(db, "prof_iyer", "pw", "faculty")
        db.add_all(
            [
                AttendanceSession(session_id="s1", section_id=section.id, faculty_id=teacher.id, subject="DS"),
                TimetableSlot(section_id=section.id, faculty_id=teacher.id, subject="DS", day_of_week="Monday",
                              start_time="09:00", end_time="10:00"),
            ]
        )
        db.commit()
        section_id = section.id
        assert client.delete(f"/users/{teacher.id}", headers=admin_headers).status_code == 200
        assert client.get("/timetable/", headers=admin_headers).json()[0]["faculty_username"] is None
        assert client.delete(f"/sections/{section_id}", headers=admin_headers).status_code == 200
        db.expire_all()
        assert db.query(AttendanceSession).one().subject == "DS"
    finally:
        db.rollback()
        db.execute(text("PRAGMA foreign_keys=OFF"))


def test_two_admins_saving_the_same_section_at_once_get_a_clear_answer(client, admin_headers, section, monkeypatch):
    monkeypatch.setattr(sections, "_refuse_used_name", lambda *args: None)  # both passed the check, one saved first
    res = client.post("/sections/", json={"name": "CSE - A", "academic_year": "3rd Year"}, headers=admin_headers)
    assert (res.status_code, res.json()["detail"]) == (409, "This already exists. Refresh the page and check.")
