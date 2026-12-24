"""Tests for cascade deletes, faculty-section mapping, session history, and Alembic migrations."""

import io
import zipfile
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
import openpyxl
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from alembic import command
from app.api import attendance, auth, students
from app.models.models import AttendanceLog, Embedding, Section, Student, now_ist
from app.services.embeddings import encode_embedding
from tests.conftest import first_sign_in, login


def _create_section(client, headers, name):
    res = client.post("/sections/", json={"name": name, "academic_year": "2025-26"}, headers=headers)
    assert res.status_code == 200
    return res.json()["id"]


def _create_student(client, headers, section_id, roll, name="Student"):
    res = client.post(
        "/students/",
        data={"name": name, "roll_number": roll, "email": "", "section_id": section_id},
        headers=headers,
    )
    assert res.status_code == 200
    return res.json()["id"]


def test_deleting_student_cascades_embeddings_and_logs(client, db, admin_headers):
    sec_id = _create_section(client, admin_headers, "CSE-A")
    student_id = _create_student(client, admin_headers, sec_id, "R101", "Asha")

    db.add(Embedding(student_id=student_id, embedding_vector=encode_embedding(np.array([1, 0, 0], dtype=np.float32))))
    db.add(AttendanceLog(student_id=student_id, session_id="sess-cascade", status="Present", confidence_score=0.9))
    db.commit()

    assert db.query(Embedding).count() == 1
    assert db.query(AttendanceLog).count() == 1

    res = client.delete(f"/students/{student_id}", headers=admin_headers)
    assert res.status_code == 200
    assert db.query(Student).count() == 0
    assert db.query(Embedding).count() == 0
    assert db.query(AttendanceLog).count() == 0


def test_faculty_section_assignment_and_restrictions(client, db, admin_headers):
    sec_a = _create_section(client, admin_headers, "SEC-A")
    sec_b = _create_section(client, admin_headers, "SEC-B")
    stu_b = _create_student(client, admin_headers, sec_b, "R202", "Bala")
    db.add(AttendanceLog(student_id=stu_b, session_id="sess-b", status="Present", confidence_score=0.88))
    db.commit()

    created = client.post(
        "/users/",
        json={"username": "fac1", "password": "pw", "role": "faculty", "section_ids": [sec_a]},
        headers=admin_headers,
    )
    assert created.status_code == 200
    fac_id = created.json()["id"]
    assert created.json()["section_ids"] == [sec_a]

    fac_headers = first_sign_in(client, "fac1", "pw")

    # Faculty sees only SEC-A
    visible_sections = [s["id"] for s in client.get("/sections/", headers=fac_headers).json()]
    assert visible_sections == [sec_a]
    assert client.get(f"/sections/{sec_a}", headers=fac_headers).status_code == 200
    assert client.get(f"/sections/{sec_b}", headers=fac_headers).status_code == 403

    # Faculty is blocked from recognizing, completing, viewing logs, or exporting SEC-B
    png = cv2.imencode(".png", np.zeros((8, 8, 3), dtype=np.uint8))[1].tobytes()
    assert (
        client.post(
            "/attendance/recognize",
            data={"section_id": sec_b, "session_id": "s-denied"},
            files={"file": ("frame.png", png, "image/png")},
            headers=fac_headers,
        ).status_code
        == 403
    )
    assert (
        client.post("/attendance/session/sess-b/complete", data={"section_id": sec_b}, headers=fac_headers).status_code
        == 403
    )
    assert client.get("/attendance/logs/sess-b", headers=fac_headers).status_code == 403
    assert client.get("/attendance/export/sess-b?format=csv", headers=fac_headers).status_code == 403

    # SEC-A complete succeeds
    assert (
        client.post("/attendance/session/sess-a/complete", data={"section_id": sec_a}, headers=fac_headers).status_code
        == 200
    )

    # Admin reassigns faculty to SEC-B
    reassigned = client.put(f"/users/{fac_id}/sections", json={"section_ids": [sec_b]}, headers=admin_headers)
    assert reassigned.status_code == 200
    assert reassigned.json()["section_ids"] == [sec_b]
    assert [s["id"] for s in client.get("/sections/", headers=fac_headers).json()] == [sec_b]
    assert client.get("/attendance/logs/sess-b", headers=fac_headers).status_code == 200


def test_past_sessions_history_and_student_filters(client, db, admin_headers):
    sec_a = _create_section(client, admin_headers, "HIST-A")
    sec_b = _create_section(client, admin_headers, "HIST-B")
    stu_a = _create_student(client, admin_headers, sec_a, "R301", "Student A")
    stu_b = _create_student(client, admin_headers, sec_b, "R302", "Student B")

    db.add_all(
        [
            AttendanceLog(
                student_id=stu_a,
                session_id="s-old",
                status="Present",
                confidence_score=0.8,
                timestamp=datetime(2026, 1, 10, 9, 0, 0),
            ),
            AttendanceLog(
                student_id=stu_a,
                session_id="s-new",
                status="Present",
                confidence_score=0.9,
                timestamp=datetime(2026, 2, 15, 10, 0, 0),
            ),
            AttendanceLog(
                student_id=stu_b,
                session_id="s-other",
                status="Present",
                confidence_score=0.85,
                timestamp=datetime(2026, 2, 15, 11, 0, 0),
            ),
        ]
    )
    db.commit()

    # All sessions
    all_sessions = client.get("/attendance/sessions", headers=admin_headers).json()
    assert [s["session_id"] for s in all_sessions] == ["s-other", "s-new", "s-old"]

    # Section filter
    sec_a_sessions = client.get(f"/attendance/sessions?section_id={sec_a}", headers=admin_headers).json()
    assert [s["session_id"] for s in sec_a_sessions] == ["s-new", "s-old"]

    # Date filter
    feb_sessions = client.get(
        "/attendance/sessions?start_date=2026-02-01&end_date=2026-02-28",
        headers=admin_headers,
    ).json()
    assert [s["session_id"] for s in feb_sessions] == ["s-other", "s-new"]

    # Invalid date returns 400
    assert client.get("/attendance/sessions?start_date=not-a-date", headers=admin_headers).status_code == 400

    # Student my-logs filters
    stu_headers = first_sign_in(client, "R301", "R301")
    filtered_logs = client.get(
        "/attendance/my-logs?status=Present&start_date=2026-02-01&end_date=2026-02-28",
        headers=stu_headers,
    ).json()
    assert [log["session_id"] for log in filtered_logs] == ["s-new"]


def test_alembic_upgrade_head(tmp_path):
    backend_dir = Path(__file__).resolve().parents[1]
    db_file = tmp_path / "alembic_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"

    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    cfg.set_main_option("sqlalchemy.url", db_url)

    command.upgrade(cfg, "head")

    engine = create_engine(db_url)
    tables = set(inspect(engine).get_table_names())
    assert {
        "users",
        "sections",
        "faculty_sections",
        "students",
        "embeddings",
        "attendance_logs",
        "attendance_sessions",
        "password_reset_otps",
    }.issubset(tables)


def test_bulk_student_import_csv(client, admin_headers):
    _create_section(client, admin_headers, "CSE-A")
    csv_body = (
        "name,roll_number,email,section\n"
        "Asha,R401,asha@example.com,CSE-A\n"
        "Bala,R402,bala@example.com,CSE-A\n"
        "Dup,R401,dup@example.com,CSE-A\n"
        "MissingSec,R403,m@example.com,NO-SUCH\n"
    ).encode("utf-8")

    res = client.post(
        "/students/import",
        files={"file": ("roster.csv", csv_body, "text/csv")},
        headers=admin_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["created_count"] == 2
    assert body["skipped_count"] == 2
    assert login(client, "R401", "R401").status_code == 200


def test_enroll_feedback_replace_and_clear(client, db, admin_headers, monkeypatch):
    sec_id = _create_section(client, admin_headers, "ENR-A")
    stu_id = _create_student(client, admin_headers, sec_id, "R501", "Enroll Stu")

    monkeypatch.setattr(
        students.face_service,
        "preprocess_image",
        lambda img: [{"face_img": np.zeros((112, 112, 3), dtype=np.uint8), "box": (0, 0, 80, 80)}],
    )
    monkeypatch.setattr(
        students.face_service,
        "generate_embedding",
        lambda face: np.array([1, 0, 0], dtype=np.float32),
    )

    png = cv2.imencode(".png", np.zeros((10, 10, 3), dtype=np.uint8))[1].tobytes()
    res = client.post(
        f"/students/{stu_id}/enroll",
        data={"replace": "false"},
        files=[
            ("files", ("good.png", png, "image/png")),
            ("files", ("broken.png", b"not-an-image", "image/png")),
        ],
        headers=admin_headers,
    )
    assert res.status_code == 200
    assert res.json()["enrolled_count"] == 1
    assert [r["status"] for r in res.json()["results"]] == ["enrolled", "invalid_image"]
    assert db.query(Embedding).filter(Embedding.student_id == stu_id).count() == 1

    # Replace existing embeddings
    res2 = client.post(
        f"/students/{stu_id}/enroll",
        data={"replace": "true"},
        files=[("files", ("good2.png", png, "image/png"))],
        headers=admin_headers,
    )
    assert res2.status_code == 200
    assert db.query(Embedding).filter(Embedding.student_id == stu_id).count() == 1

    # Clear embeddings
    cleared = client.delete(f"/students/{stu_id}/embeddings", headers=admin_headers)
    assert cleared.status_code == 200
    assert cleared.json()["deleted_count"] == 1
    assert db.query(Embedding).filter(Embedding.student_id == stu_id).count() == 0


def test_manual_attendance_subject_analytics_and_alerts(client, db, admin_headers, monkeypatch):
    sec_id = _create_section(client, admin_headers, "ANA-A")
    s1 = _create_student(client, admin_headers, sec_id, "R601", "Present Stu")
    s2 = _create_student(client, admin_headers, sec_id, "R602", "Late Stu")
    # Student below threshold with email
    res_s3 = client.post(
        "/students/",
        data={"name": "Low Stu", "roll_number": "R603", "email": "low@example.com", "section_id": sec_id},
        headers=admin_headers,
    )
    assert res_s3.status_code == 200

    assert (
        client.post(
            "/attendance/manual",
            json={"session_id": "s-subj", "section_id": sec_id, "student_id": s1, "status": "Present", "subject": "CS301"},
            headers=admin_headers,
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/attendance/manual",
            json={"session_id": "s-subj", "section_id": sec_id, "student_id": s2, "status": "Late", "subject": "CS301"},
            headers=admin_headers,
        ).status_code
        == 200
    )

    sessions = client.get("/attendance/sessions", headers=admin_headers).json()
    assert sessions[0]["subject"] == "CS301"
    assert sessions[0]["present_count"] == 1
    assert sessions[0]["late_count"] == 1

    stu_headers = first_sign_in(client, "R601", "R601")
    my_logs = client.get("/attendance/my-logs", headers=stu_headers).json()
    assert my_logs[0]["subject"] == "CS301"

    analytics = client.get(f"/attendance/analytics?section_id={sec_id}&threshold=75", headers=admin_headers).json()
    assert analytics["defaulters_count"] == 1
    by_roll = {r["roll_number"]: r for r in analytics["students"]}
    assert by_roll["R601"]["attendance_percentage"] == 100.0
    assert by_roll["R602"]["attendance_percentage"] == 100.0
    assert by_roll["R603"]["below_threshold"] is True

    sent = []
    monkeypatch.setattr(attendance, "send_low_attendance_email", lambda *args: sent.append(args))
    alerts = client.post(
        "/attendance/alerts/low-attendance",
        json={"section_id": sec_id, "threshold": 75.0},
        headers=admin_headers,
    )
    assert alerts.status_code == 200
    assert alerts.json()["notified_students"] == ["R603"]
    assert len(sent) == 1


def test_liveness_verification_requires_frame_change(client, db, faculty_headers, monkeypatch):
    from app.models.models import FacultySection, User

    section = Section(name="LIV-A", academic_year="2025-26")
    db.add(section)
    db.commit()
    teacher = db.query(User).filter(User.username == "teacher").first()
    db.add(FacultySection(user_id=teacher.id, section_id=section.id))
    db.commit()
    student = Student(name="Live Stu", roll_number="R701", section_id=section.id)
    db.add(student)
    db.commit()
    db.add(Embedding(student_id=student.id, embedding_vector=encode_embedding(np.array([1, 0, 0], dtype=np.float32))))
    db.commit()

    frame_state = {"shift": 0}
    monkeypatch.setattr(
        attendance.face_service,
        "preprocess_image",
        lambda img: [
            {
                "face_img": np.full((112, 112, 3), frame_state["shift"] * 40, dtype=np.uint8),
                "box": (10 + frame_state["shift"] * 10, 10, 60, 60),
            }
        ],
    )
    monkeypatch.setattr(
        attendance.face_service,
        "generate_embedding",
        lambda face: np.array([1, 0, 0], dtype=np.float32),
    )

    png = cv2.imencode(".png", np.zeros((16, 16, 3), dtype=np.uint8))[1].tobytes()
    # Frame 1: pending liveness
    r1 = client.post(
        "/attendance/recognize",
        data={"section_id": section.id, "session_id": "s-live", "require_liveness": "true"},
        files={"file": ("f1.png", png, "image/png")},
        headers=faculty_headers,
    )
    assert r1.status_code == 200
    assert r1.json()["faces"][0]["status"] == "LivenessPending"
    assert db.query(AttendanceLog).filter(AttendanceLog.session_id == "s-live").count() == 0

    # Frame 2 (identical static photo): still pending
    r2 = client.post(
        "/attendance/recognize",
        data={"section_id": section.id, "session_id": "s-live", "require_liveness": "true"},
        files={"file": ("f2.png", png, "image/png")},
        headers=faculty_headers,
    )
    assert r2.json()["faces"][0]["status"] == "LivenessPending"

    # Frame 3 (natural motion/change): verified and logged
    frame_state["shift"] = 1
    r3 = client.post(
        "/attendance/recognize",
        data={"section_id": section.id, "session_id": "s-live", "require_liveness": "true"},
        files={"file": ("f3.png", png, "image/png")},
        headers=faculty_headers,
    )
    assert r3.json()["faces"][0]["status"] == "Identified"
    assert db.query(AttendanceLog).filter(AttendanceLog.session_id == "s-live").count() == 1


def test_self_service_otp_password_reset(client, admin_headers, monkeypatch):
    sec_id = _create_section(client, admin_headers, "OTP-A")
    res = client.post(
        "/students/",
        data={"name": "OTP Stu", "roll_number": "R801", "email": "otp@example.com", "section_id": sec_id},
        headers=admin_headers,
    )
    assert res.status_code == 200

    captured = []
    monkeypatch.setattr(auth, "send_password_reset_otp_email", lambda to_email, username, otp: captured.append((to_email, username, otp)))

    # Mismatched email does not send OTP
    client.post("/auth/request-otp", json={"username": "R801", "email": "wrong@example.com"})
    assert len(captured) == 0

    # Matching email sends OTP
    req = client.post("/auth/request-otp", json={"username": "R801", "email": "otp@example.com"})
    assert req.status_code == 200
    assert len(captured) == 1
    otp = captured[0][2]

    # Wrong OTP fails
    bad = client.post(
        "/auth/reset-password-otp",
        json={"username": "R801", "otp": "000000", "new_password": "NewPassword123"},
    )
    assert bad.status_code == 400

    # Valid OTP resets password and marks OTP used
    ok = client.post(
        "/auth/reset-password-otp",
        json={"username": "R801", "otp": otp, "new_password": "NewPassword123"},
    )
    assert ok.status_code == 200
    assert login(client, "R801", "NewPassword123").status_code == 200

    # Reusing the same OTP fails
    reuse = client.post(
        "/auth/reset-password-otp",
        json={"username": "R801", "otp": otp, "new_password": "AnotherPassword123"},
    )
    assert reuse.status_code == 400


def test_bulk_zip_face_enrollment(client, db, admin_headers, monkeypatch):
    sec_id = _create_section(client, admin_headers, "ZIP-A")
    stu_id = _create_student(client, admin_headers, sec_id, "R901", "Zip Student")

    monkeypatch.setattr(
        students.face_service,
        "preprocess_image",
        lambda img: [{"face_img": np.zeros((112, 112, 3), dtype=np.uint8), "box": (0, 0, 80, 80)}],
    )
    monkeypatch.setattr(
        students.face_service,
        "generate_embedding",
        lambda face: np.array([1, 0, 0], dtype=np.float32),
    )

    png = cv2.imencode(".png", np.zeros((10, 10, 3), dtype=np.uint8))[1].tobytes()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("R901.png", png)
        zf.writestr("UNKNOWN.png", png)
    buf.seek(0)

    res = client.post(
        "/students/enroll-zip",
        data={"replace": "true"},
        files={"file": ("faces.zip", buf.getvalue(), "application/zip")},
        headers=admin_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["enrolled_students"] == 1
    assert body["enrolled_images"] == 1
    assert db.query(Embedding).filter(Embedding.student_id == stu_id).count() == 1


def test_attendance_register_matrix_export(client, admin_headers):
    sec_id = _create_section(client, admin_headers, "REG-A")
    s1 = _create_student(client, admin_headers, sec_id, "R910", "Alice")
    s2 = _create_student(client, admin_headers, sec_id, "R911", "Bob")

    client.post(
        "/attendance/manual",
        json={"session_id": "2026-12-01T09:00:00", "section_id": sec_id, "student_id": s1, "status": "Present", "subject": "Math"},
        headers=admin_headers,
    )
    client.post(
        "/attendance/manual",
        json={"session_id": "2026-12-01T09:00:00", "section_id": sec_id, "student_id": s2, "status": "Late", "subject": "Math"},
        headers=admin_headers,
    )

    excel_res = client.get(f"/attendance/register?section_id={sec_id}&subject=Math&format=excel", headers=admin_headers)
    assert excel_res.status_code == 200
    sheet = openpyxl.load_workbook(io.BytesIO(excel_res.content))["Register"]
    assert sheet["A2"].value == "R910"
    assert sheet["C2"].value == "P"
    assert sheet["C3"].value == "L"


def test_timetable_requests_summary_and_audit(client, admin_headers):
    sec_a = _create_section(client, admin_headers, "TT-A")
    sec_b = _create_section(client, admin_headers, "TT-B")
    _create_student(client, admin_headers, sec_a, "R920", "Req Stu")

    fac = client.post(
        "/users/",
        json={"username": "fac_tt", "password": "pw", "role": "faculty", "section_ids": [sec_a]},
        headers=admin_headers,
    ).json()

    slot_a = client.post(
        "/timetable/",
        json={
            "section_id": sec_a,
            "faculty_id": fac["id"],
            "subject": "CS301",
            "day_of_week": "Monday",
            "start_time": "09:00",
            "end_time": "10:00",
        },
        headers=admin_headers,
    )
    assert slot_a.status_code == 200
    slot_b = client.post(
        "/timetable/",
        json={
            "section_id": sec_b,
            "subject": "CS302",
            "day_of_week": "Tuesday",
            "start_time": "11:00",
            "end_time": "12:00",
        },
        headers=admin_headers,
    )
    assert slot_b.status_code == 200

    fac_headers = first_sign_in(client, "fac_tt", "pw")
    visible_slots = client.get("/timetable/", headers=fac_headers).json()
    assert [s["subject"] for s in visible_slots] == ["CS301"]

    # Student submits leave request; faculty approves -> no class yet, then Excused in the class held that day
    leave_day = now_ist().strftime("%Y-%m-%d")
    stu_headers = first_sign_in(client, "R920", "R920")
    req_res = client.post(
        "/attendance/requests",
        json={"session_id": leave_day, "subject": "CS301", "request_type": "leave", "reason": "Medical"},
        headers=stu_headers,
    )
    assert req_res.status_code == 200
    req_id = req_res.json()["id"]

    approve = client.put(f"/attendance/requests/{req_id}", json={"status": "Approved"}, headers=fac_headers)
    assert approve.status_code == 200
    assert client.get("/attendance/my-summary", headers=stu_headers).json() == []

    held = client.post(
        f"/attendance/session/{leave_day}T03:30:00.000Z/complete",
        data={"section_id": sec_a, "subject": "CS301"},
        headers=fac_headers,
    )
    assert held.json()["absent_students"] == []

    summary = client.get("/attendance/my-summary", headers=stu_headers).json()
    assert summary[0]["subject"] == "CS301"
    assert summary[0]["excused_count"] == 1
    assert summary[0]["attendance_percentage"] == 100.0

    # Admin deletes timetable slot & reads audit logs
    assert client.delete(f"/timetable/{slot_b.json()['id']}", headers=admin_headers).status_code == 200
    audits = client.get("/audit-logs/", headers=admin_headers).json()
    actions = {a["action"] for a in audits}
    assert {"timetable_create", "timetable_delete", "request_approved"}.issubset(actions)


def test_bulk_sections_faculty_and_timetable_import(client, admin_headers):
    # 1. Sections bulk import (with duplicate + missing year fallback handling)
    sec_csv = (
        "name,academic_year\n"
        "AIML-A,2026-2027\n"
        "AIML-B,\n"
        "aiml-a,2026-2027\n"
    ).encode("utf-8")
    res_sec = client.post(
        "/sections/import",
        data={"academic_year": "2026-2027"},
        files={"file": ("sections.csv", sec_csv, "text/csv")},
        headers=admin_headers,
    )
    assert res_sec.status_code == 200
    assert res_sec.json()["created_count"] == 2
    assert res_sec.json()["skipped_count"] == 1

    # 2. Faculty bulk import (xlsx with assigned sections + default password fallback + error row)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["username", "password", "email", "sections"])
    ws.append(["prof_aiml1", "", "p1@example.com", "AIML-A, AIML-B"])
    ws.append(["prof_aiml2", "Custom#99", "p2@example.com", ""])
    ws.append(["prof_bad", "x", "bad@example.com", "NO-SECTION"])
    buf = io.BytesIO()
    wb.save(buf)

    res_fac = client.post(
        "/users/import",
        data={"default_password": "TempPass@1"},
        files={"file": ("faculty.xlsx", buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers=admin_headers,
    )
    assert res_fac.status_code == 200
    fac_body = res_fac.json()
    assert fac_body["created_count"] == 2
    assert fac_body["skipped_count"] == 1
    assert len(fac_body["created"][0]["section_ids"]) == 2
    assert login(client, "prof_aiml1", "TempPass@1").status_code == 200
    assert login(client, "prof_aiml2", "Custom#99").status_code == 200

    # An admin row with no password must not get the shared faculty password
    res_admin = client.post(
        "/users/import",
        data={"default_password": "TempPass@1"},
        files={"file": ("admins.csv", b"username,role\nimported_admin,admin\n", "text/csv")},
        headers=admin_headers,
    )
    assert res_admin.json()["created_count"] == 1
    assert res_admin.json()["created"][0]["password"] != "TempPass@1"

    # 3. Timetable bulk import
    tt_csv = (
        "section,faculty,subject,day_of_week,start_time,end_time\n"
        "AIML-A,prof_aiml1,Machine Learning,Monday,09:00,10:00\n"
        "AIML-B,,Deep Learning,Friday,11:00,12:00\n"
        "MISSING,prof_aiml1,NLP,Monday,10:00,11:00\n"
    ).encode("utf-8")
    res_tt = client.post(
        "/timetable/import",
        files={"file": ("timetable.csv", tt_csv, "text/csv")},
        headers=admin_headers,
    )
    assert res_tt.status_code == 200
    assert res_tt.json()["created_count"] == 2
    assert res_tt.json()["skipped_count"] == 1

    # Verify audit logs captured all three bulk imports
    audits = client.get("/audit-logs/", headers=admin_headers).json()
    actions = {a["action"] for a in audits}
    assert {"bulk_section_import", "bulk_user_import", "bulk_timetable_import"}.issubset(actions)


def test_section_year_branch_section_combination(client, admin_headers):
    created = client.post(
        "/sections/",
        json={"academic_year": "3rd Year", "branch": "CSE", "section_code": "A"},
        headers=admin_headers,
    )
    assert created.status_code == 200
    body = created.json()
    assert body["name"] == "3rd Year - CSE - A"
    assert body["branch"] == "CSE"
    assert body["section_code"] == "A"

    csv_body = "year,branch,section\n3rd Year,ECE,B\n".encode("utf-8")
    imported = client.post(
        "/sections/import",
        files={"file": ("sections.csv", csv_body, "text/csv")},
        headers=admin_headers,
    )
    assert imported.status_code == 200
    assert imported.json()["created_count"] == 1
    assert imported.json()["created"][0]["name"] == "3rd Year - ECE - B"

    # Full name appears on /auth/token for faculty & students
    fac = client.post(
        "/users/",
        json={"username": "fac_named", "full_name": "Dr. Rajesh Sharma", "password": "pw", "role": "faculty"},
        headers=admin_headers,
    )
    assert fac.status_code == 200
    assert fac.json()["full_name"] == "Dr. Rajesh Sharma"
    assert login(client, "fac_named", "pw").json()["full_name"] == "Dr. Rajesh Sharma"

    _create_student(client, admin_headers, body["id"], "CS24099", "Aarav Sharma")
    assert login(client, "CS24099", "CS24099").json()["full_name"] == "Aarav Sharma"

    # Excel template downloads return valid .xlsx workbooks with expected headers
    for target, expected_first_col in [
        ("students", "name"),
        ("sections", "year"),
        ("faculty", "username"),
        ("timetable", "section"),
    ]:
        tpl = client.get(f"/students/import-template?target={target}", headers=admin_headers)
        assert tpl.status_code == 200
        wb = openpyxl.load_workbook(io.BytesIO(tpl.content))
        assert wb.active["A1"].value == expected_first_col


def test_audit_log_filters_action_search_and_dates(client, db, admin_headers):
    from app.models.models import AuditLog

    db.add_all(
        [
            AuditLog(
                actor_username="admin",
                action="password_reset",
                target="prof_sharma",
                details="force_first_login=True",
                created_at=datetime(2026, 12, 10, 9, 0),
            ),
            AuditLog(
                actor_username="prof_sharma",
                action="manual_attendance_override",
                target="CS24001",
                details="session=s1 status=Present",
                created_at=datetime(2026, 12, 18, 11, 0),
            ),
        ]
    )
    db.commit()

    by_action = client.get("/audit-logs/?action=password_reset", headers=admin_headers).json()
    assert [a["target"] for a in by_action] == ["prof_sharma"]

    by_search = client.get("/audit-logs/?search=CS24001", headers=admin_headers).json()
    assert [a["action"] for a in by_search] == ["manual_attendance_override"]

    by_dates = client.get(
        "/audit-logs/?start_date=2026-12-15&end_date=2026-12-19",
        headers=admin_headers,
    ).json()
    assert len(by_dates) == 1
    assert by_dates[0]["actor_username"] == "prof_sharma"


def test_student_my_sessions_filtered_by_date(client, db, admin_headers):
    from app.models.models import AttendanceSession

    sec_id = _create_section(client, admin_headers, "3rd Year - CSE - A")
    stu_id = _create_student(client, admin_headers, sec_id, "CS24010", "Stu Ten")

    db.add_all(
        [
            AttendanceSession(
                session_id="sess-dec19",
                section_id=sec_id,
                subject="Data Structures",
                created_at=datetime(2026, 12, 19, 9, 0),
            ),
            AttendanceSession(
                session_id="sess-dec18",
                section_id=sec_id,
                subject="Algorithms",
                created_at=datetime(2026, 12, 18, 11, 0),
            ),
            AttendanceLog(
                student_id=stu_id,
                session_id="sess-dec19",
                status="Present",
                confidence_score=0.95,
                timestamp=datetime(2026, 12, 19, 9, 2),
            ),
        ]
    )
    db.commit()

    stu_headers = first_sign_in(client, "CS24010", "CS24010")
    on_dec19 = client.get("/attendance/my-sessions?date=2026-12-19", headers=stu_headers).json()
    assert len(on_dec19) == 1
    assert on_dec19[0]["session_id"] == "sess-dec19"
    assert on_dec19[0]["subject"] == "Data Structures"
    assert on_dec19[0]["my_status"] == "Present"

    on_dec20 = client.get("/attendance/my-sessions?date=2026-12-20", headers=stu_headers).json()
    assert on_dec20 == []


def test_username_with_other_letter_case_is_already_taken(client, admin_headers):
    def create(username):
        body = {"username": username, "password": "Faculty@123", "role": "faculty"}
        return client.post("/users/", json=body, headers=admin_headers)

    assert create("rajesh.kumar").status_code == 200
    again = create("Rajesh.Kumar")
    assert again.status_code == 400
    assert again.json()["detail"] == "Username already registered"
    assert create("rajesh.reddy").status_code == 200


def test_faculty_import_all_means_every_section_and_blank_means_none(client, db, admin_headers):
    db.add_all([Section(name="CSE-A", academic_year="2026-2027"), Section(name="CSE-B", academic_year="2026-2027")])
    db.commit()
    rows = b"username,password,sections\nprof_all,Pass@123,All\nprof_none,Pass@123,\n"
    res = client.post("/users/import", files={"file": ("faculty.csv", rows, "text/csv")}, headers=admin_headers)
    assert [len(user["section_ids"]) for user in res.json()["created"]] == [2, 0]
