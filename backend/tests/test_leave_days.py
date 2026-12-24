"""An approved leave is not a class: it never changes a total, and excuses its student from classes held that day."""

import io
from datetime import datetime, timedelta

import pytest

from app.api import attendance
from app.models.models import (
    AttendanceLog,
    AttendanceRequest,
    AttendanceSession,
    FacultySection,
    Section,
    Student,
    now_ist,
)
from tests.conftest import auth_header, make_user

TODAY = now_ist().strftime("%Y-%m-%d")
OLD_DAY = "2026-12-18"
OLD_CLASS = "2026-12-18T03:30:00.000Z"
MORNING, NOON = f"{TODAY}T03:30:00.000Z", f"{TODAY}T06:30:00.000Z"


@pytest.fixture()
def school(client, db):
    """One section with a teacher and two students; both came to the only class so far."""
    section = Section(name="CSE - A", academic_year="3rd Year")
    teacher = make_user(db, "prof_iyer", "pw", "faculty")
    db.add(section)
    db.flush()
    db.add(FacultySection(user_id=teacher.id, section_id=section.id))
    for roll in ("CS1", "CS2"):
        make_user(db, roll, "pw", "student")
        db.add(Student(name=f"Student {roll}", roll_number=roll, email=f"{roll}@example.com", section_id=section.id))
    db.commit()
    school = School(client, db, section.id, auth_header(client, "prof_iyer", "pw"))
    school.add_old_class(OLD_CLASS, datetime(2026, 12, 18, 9, 0), CS1="Present", CS2="Present")
    return school


class School:
    def __init__(self, client, db, section_id, teacher):
        self.client, self.db, self.section_id, self.teacher = client, db, section_id, teacher
        self.ids = {s.roll_number: s.id for s in db.query(Student)}
        self.students = {roll: auth_header(client, roll, "pw") for roll in self.ids}

    def add_old_class(self, session_id, started, **statuses):
        self.db.add(AttendanceSession(session_id=session_id, section_id=self.section_id, subject="DBMS", created_at=started))
        for roll, status in statuses.items():
            self.db.add(AttendanceLog(student_id=self.ids[roll], session_id=session_id, status=status,
                                      timestamp=started, confidence_score=0.8))
        self.db.commit()

    def leave(self, day, answer="Approved", roll="CS1"):
        body = {"session_id": day, "request_type": "leave", "reason": "Fever"}
        res = self.client.post("/attendance/requests", json=body, headers=self.students[roll])
        assert res.status_code == 200, res.text
        self.answer(res.json()["id"], answer)

    def answer(self, request_id, answer):
        url = f"/attendance/requests/{request_id}"
        assert self.client.put(url, json={"status": answer}, headers=self.teacher).status_code == 200

    def mark(self, session_id, roll, status="Present"):
        body = {"session_id": session_id, "section_id": self.section_id, "student_id": self.ids[roll],
                "status": status, "subject": "DBMS"}
        return self.client.post("/attendance/manual", json=body, headers=self.teacher)

    def complete(self, session_id):
        url = f"/attendance/session/{session_id}/complete"
        res = self.client.post(url, data={"section_id": self.section_id}, headers=self.teacher)
        assert res.status_code == 200
        return {s["roll_number"] for s in res.json()["absent_students"]}

    def get(self, url, headers=None):
        res = self.client.get(url, headers=headers or self.teacher)
        assert res.status_code == 200, res.text
        return res

    def totals(self):
        """{roll: (classes, attended, percent)}, the same in analytics and on the student's own page."""
        rows = self.get(f"/attendance/analytics?section_id={self.section_id}").json()["students"]
        result = {r["roll_number"]: (r["total_sessions"], r["attended_count"], r["attendance_percentage"]) for r in rows}
        for roll, headers in self.students.items():
            subjects = self.get("/attendance/my-summary", headers).json()
            own = (sum(s["total_sessions"] for s in subjects), sum(s["attended_count"] for s in subjects))
            assert own == result[roll][:2]
        return result

    def register(self, query=""):
        import pandas as pd

        res = self.get(f"/attendance/register?section_id={self.section_id}&format=csv{query}")
        return pd.read_csv(io.StringIO(res.text)).set_index("Roll Number")

    def status(self, session_id, roll):
        self.db.expire_all()
        log = self.db.query(AttendanceLog).filter_by(session_id=session_id, student_id=self.ids[roll]).one_or_none()
        return log.status if log else None


def test_leave_on_a_day_without_a_class_counts_for_nobody(school):
    before = school.totals()
    register = school.register()
    future = (now_ist() + timedelta(days=3)).strftime("%Y-%m-%d")
    for day in (future, "2026-12-19"):
        school.leave(day)
    assert school.totals() == before == {"CS1": (1, 1, 100.0), "CS2": (1, 1, 100.0)}
    assert school.register().equals(register)
    assert [s["session_id"] for s in school.get("/attendance/sessions").json()] == [OLD_CLASS]
    assert [log["session_id"] for log in school.get("/attendance/my-logs", school.students["CS1"]).json()] == [OLD_CLASS]
    # It is shown as an approved leave only.
    requests = school.get("/attendance/requests", school.students["CS1"]).json()
    assert {(r["session_id"], r["status"]) for r in requests} == {(future, "Approved"), ("2026-12-19", "Approved")}
    assert school.db.query(AttendanceSession).count() == 1


def test_leave_approved_before_the_class_excuses_only_that_student(school):
    school.leave(TODAY)
    assert school.mark(MORNING, "CS2").status_code == 200
    assert school.status(MORNING, "CS1") == "Excused"
    assert school.complete(MORNING) == set()
    assert school.totals() == {"CS1": (2, 2, 100.0), "CS2": (2, 2, 100.0)}


def test_leave_approved_after_the_class_excuses_the_absent_student(school):
    school.add_old_class("2026-12-19T03:30:00.000Z", datetime(2026, 12, 19, 9, 0), CS2="Present")
    school.add_old_class("2026-12-19T06:30:00.000Z", datetime(2026, 12, 19, 12, 0), CS1="Absent", CS2="Absent")
    assert school.totals() == {"CS1": (3, 1, 33.3), "CS2": (3, 2, 66.7)}
    school.leave("2026-12-19")
    assert school.totals() == {"CS1": (3, 3, 100.0), "CS2": (3, 2, 66.7)}


def test_leave_does_not_replace_a_class_the_student_came_to(school):
    school.leave(OLD_DAY)
    assert school.status(OLD_CLASS, "CS1") == "Present"


def test_two_classes_on_one_day(school):
    school.mark(MORNING, "CS2")
    school.leave(TODAY)  # between the two classes
    school.mark(NOON, "CS2", "Absent")
    assert [school.status(c, "CS1") for c in (MORNING, NOON)] == ["Excused", "Excused"]
    assert [school.status(c, "CS2") for c in (MORNING, NOON)] == ["Present", "Absent"]
    assert school.totals() == {"CS1": (3, 3, 100.0), "CS2": (3, 2, 66.7)}


def test_leave_for_one_class_does_not_cover_the_other_one(school):
    school.mark(MORNING, "CS2")
    school.mark(NOON, "CS2")
    school.leave(NOON)
    assert [school.status(c, "CS1") for c in (MORNING, NOON)] == [None, "Excused"]


@pytest.mark.parametrize("answer", ["Rejected", None])
def test_rejected_or_unanswered_leave_changes_nothing(school, answer):
    if answer:
        school.leave(TODAY, answer)
    else:
        body = {"session_id": TODAY, "request_type": "leave", "reason": "Fever"}
        assert school.client.post("/attendance/requests", json=body, headers=school.students["CS1"]).status_code == 200
    school.mark(MORNING, "CS2")
    assert school.status(MORNING, "CS1") is None
    assert school.complete(MORNING) == {"CS1"}
    assert school.totals() == {"CS1": (2, 1, 50.0), "CS2": (2, 2, 100.0)}


def test_the_teacher_can_still_change_an_excused_student(school):
    school.leave(TODAY)
    assert school.mark(MORNING, "CS1", "Present").status_code == 200
    assert school.status(MORNING, "CS1") == "Present"
    school.mark(MORNING, "CS2")
    school.mark(MORNING, "CS1", "Absent")
    assert school.complete(MORNING) == {"CS1"}  # finishing the class keeps the teacher's choice
    assert school.status(MORNING, "CS1") == "Absent"


def test_leave_never_adds_a_class_to_the_reports_of_other_students(school):
    # Nobody was marked in this class, so the register does not list it, with or without a leave.
    school.add_old_class("2026-12-19T03:30:00.000Z", datetime(2026, 12, 19, 9, 0))
    before = school.register()
    school.leave("2026-12-19")
    assert school.register().equals(before)
    # A leave approved today for an old class belongs to the day of that class, not to today.
    today = school.client.get(
        f"/attendance/register?section_id={school.section_id}&start_date={TODAY}&end_date={TODAY}", headers=school.teacher
    )
    assert today.status_code == 404
    assert school.get(f"/attendance/sessions?start_date={TODAY}&end_date={TODAY}").json() == []


def test_a_correction_approved_later_stays_on_the_day_of_the_class(school):
    school.add_old_class("2026-12-19T03:30:00.000Z", datetime(2026, 12, 19, 9, 0), CS2="Present")
    body = {"session_id": "2026-12-19T03:30:00.000Z", "request_type": "correction", "reason": "I was there"}
    res = school.client.post("/attendance/requests", json=body, headers=school.students["CS1"])
    school.answer(res.json()["id"], "Approved")
    assert school.status("2026-12-19T03:30:00.000Z", "CS1") == "Present"
    assert list(school.register("&start_date=2026-12-19&end_date=2026-12-19")["Attended"]) == [1, 1]
    assert school.get(f"/attendance/sessions?start_date={TODAY}&end_date={TODAY}").json() == []


def test_leave_sends_no_low_attendance_email_to_others(school, monkeypatch):
    sent = []
    monkeypatch.setattr(attendance, "send_low_attendance_email", lambda email, *rest: sent.append(email))
    school.leave((now_ist() + timedelta(days=1)).strftime("%Y-%m-%d"))
    body = {"section_id": school.section_id, "threshold": 75}
    res = school.client.post("/attendance/alerts/low-attendance", json=body, headers=school.teacher)
    assert (res.json()["notified_count"], sent) == (0, [])


def test_old_leave_rows_from_before_this_rule_are_not_counted(school):
    """Older versions saved an approved leave as a class of the whole section."""
    school.add_old_class("2026-12-19", datetime(2026, 12, 20, 10, 0), CS1="Excused")
    assert school.totals() == {"CS1": (1, 1, 100.0), "CS2": (1, 1, 100.0)}
    assert list(school.register()["Total Sessions"]) == [1, 1]
    assert [s["session_id"] for s in school.get("/attendance/sessions").json()] == [OLD_CLASS]
    assert [log["session_id"] for log in school.get("/attendance/my-logs", school.students["CS1"]).json()] == [OLD_CLASS]


def test_nobody_can_take_attendance_on_a_leave_day(school):
    res = school.mark("2026-12-19", "CS2")
    assert (res.status_code, res.json()["detail"]) == (400, "This is a leave day, not a class. Start a session first.")
    # An old request for a correction on a date alone has no class to correct.
    old = AttendanceRequest(student_id=school.ids["CS1"], session_id="2026-12-19", request_type="correction", reason="r")
    school.db.add(old)
    school.db.commit()
    url = f"/attendance/requests/{old.id}"
    res = school.client.put(url, json={"status": "Approved"}, headers=school.teacher)
    assert (res.status_code, res.json()["detail"]) == (400, "There was no class on that day to correct. Reject this request.")
    school.answer(old.id, "Rejected")
