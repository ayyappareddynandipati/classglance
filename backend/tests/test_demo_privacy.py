"""Demo accounts see only demo data, also when real data is in the same database."""

from datetime import date, datetime

import numpy as np
import pytest

from app.demo import seed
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
    User,
)
from tests.conftest import auth_header, make_user
from tests.test_demo import demo_headers

FAKE_VECTORS = [np.ones(128, dtype=np.float32) * i for i in range(1, 6)]
REAL_SESSION = "2026-12-20T03:30:00.000Z"
NO_SECTION_SESSION = "2026-12-20T05:30:00.000Z"
DEMO_ACCOUNTS = [("demo_admin", "admin"), ("demo_faculty", "faculty"), ("DEMO001", "student")]


@pytest.fixture()
def real_ids(db):
    """Real rows of every kind, all marked "Secret", next to the demo rows."""
    seed.refresh_demo_data(db, date(2026, 12, 21), face_vectors=FAKE_VECTORS)
    make_user(db, "Secret_admin", "real-pass", "admin")
    teacher = make_user(db, "Secret_teacher", "real-pass", "faculty")
    make_user(db, "Secret_roll", "real-pass", "student")
    section = Section(name="Secret section", academic_year="1st Year")
    db.add(section)
    db.flush()
    student = Student(name="Secret Student", roll_number="Secret_roll", email="Secret@example.com", section_id=section.id)
    loose = Student(name="Secret Loose", roll_number="Secret_loose", section_id=None)
    db.add_all([student, loose])
    db.flush()
    started = datetime(2026, 12, 20, 9)
    db.add_all(
        [
            FacultySection(user_id=teacher.id, section_id=section.id),
            TimetableSlot(section_id=section.id, faculty_id=teacher.id, subject="Secret subject",
                          day_of_week="Monday", start_time="09:00", end_time="10:00"),
            AttendanceSession(session_id=REAL_SESSION, section_id=section.id, subject="Secret subject", created_at=started),
            AttendanceLog(student_id=student.id, session_id=REAL_SESSION, status="Present", confidence_score=0.9, timestamp=started),
            AttendanceLog(student_id=loose.id, session_id=NO_SECTION_SESSION, status="Present", confidence_score=0.9, timestamp=started),
            AttendanceRequest(student_id=student.id, session_id=REAL_SESSION, request_type="leave", reason="Secret reason"),
            AuditLog(actor_username="Secret_admin", action="user_deleted", target="Secret target"),
        ]
    )
    db.commit()
    return {"section_id": section.id, "student_id": student.id}


def _all_get_urls(ids):
    """Every GET route the app has, so a route added later is checked too."""
    for path, methods in app.openapi()["paths"].items():
        if "get" not in methods:
            continue
        for session_id in (REAL_SESSION, NO_SECTION_SESSION):
            url = path.format(section_id=ids["section_id"], session_id=session_id)
            yield url
            yield f"{url}?section_id={ids['section_id']}&format=csv"
            yield f"{url}?search=Secret&actor=Secret&format=csv"


@pytest.mark.parametrize(("username", "role"), DEMO_ACCOUNTS)
def test_no_route_shows_real_data_to_a_demo_account(client, real_ids, username, role):
    headers = demo_headers(username, role)
    for url in _all_get_urls(real_ids):
        res = client.get(url, headers=headers)
        assert res.status_code < 500, url
        # The app may repeat what was asked for in the URL, but never return real rows.
        assert "Secret" not in res.text, url


def test_the_check_above_would_notice_real_data(client, real_ids):
    headers = auth_header(client, "Secret_admin", "real-pass")
    leaking = {url.split("?")[0] for url in _all_get_urls(real_ids) if "Secret" in client.get(url, headers=headers).text}
    assert {
        "/users/", "/students/", "/sections/", f"/sections/{real_ids['section_id']}", "/timetable/", "/audit-logs/",
        "/attendance/sessions", "/attendance/analytics", "/attendance/register", "/attendance/requests",
        f"/attendance/logs/{REAL_SESSION}", f"/attendance/export/{REAL_SESSION}", f"/attendance/logs/{NO_SECTION_SESSION}",
    } <= leaking


def test_demo_admin_still_sees_the_whole_demo(client, real_ids):
    headers = demo_headers("demo_admin", "admin")

    def get(url):
        return client.get(url, headers=headers).json()

    assert [s["name"] for s in get("/sections/")] == [seed.DEMO_SECTION_NAME]
    assert {u["username"] for u in get("/users/")} == set(seed.DEMO_USERNAMES)
    assert {s["roll_number"] for s in get("/students/")} == {roll for roll, _name in seed.DEMO_STUDENTS}
    assert len(get("/timetable/")) == len(seed.TIMETABLE)
    assert {row["actor_username"] for row in get("/audit-logs/")} == {"demo_admin", "demo_faculty"}
    assert len(get("/attendance/analytics")["students"]) == len(seed.DEMO_STUDENTS)
    assert len(get("/attendance/requests")) == 2
    sessions = get("/attendance/sessions")
    assert sessions
    assert get(f"/attendance/logs/{sessions[0]['session_id']}")


def test_real_admin_still_sees_everything(client, db, real_ids):
    headers = auth_header(client, "Secret_admin", "real-pass")
    assert len(client.get("/users/", headers=headers).json()) == db.query(User).count()
    assert len(client.get("/sections/", headers=headers).json()) == 2
    assert len(client.get("/students/", headers=headers).json()) == len(seed.DEMO_STUDENTS) + 2


def test_demo_sees_nothing_when_the_demo_section_is_missing(client, db, real_ids):
    demo_section = db.query(Section).filter(Section.name == seed.DEMO_SECTION_NAME).one()
    demo_section.name = "Renamed by a real admin"
    db.commit()
    for url in ("/sections/", "/students/", "/timetable/", "/attendance/sessions"):
        assert client.get(url, headers=demo_headers("demo_admin", "admin")).json() == []


def test_demo_reports_can_be_downloaded(client, real_ids):
    headers = demo_headers("demo_faculty", "faculty")
    sessions = client.get("/attendance/sessions", headers=headers).json()
    with_absent = next(s for s in sessions if s["absent_count"])  # an absent student has no match score
    csv = client.get(f"/attendance/export/{with_absent['session_id']}?format=csv", headers=headers)
    assert csv.status_code == 200
    rows = csv.text.strip().splitlines()
    assert len(rows) == 1 + with_absent["total_students"]
    assert any("Absent" in row and row.endswith(",") for row in rows)
    excel = client.get(f"/attendance/export/{with_absent['session_id']}?format=excel", headers=headers)
    assert (excel.status_code, excel.content[:2]) == (200, b"PK")
