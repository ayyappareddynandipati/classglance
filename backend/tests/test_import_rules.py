"""List endpoints return every row, and bulk imports reject bad emails, bad times and clashes."""

from app.models.models import Section, Student, TimetableSlot, User
from tests.conftest import make_user


def _csv(client, headers, endpoint, body):
    return client.post(endpoint, headers=headers, files={"file": ("data.csv", body.encode(), "text/csv")})


# --- #1: lists are not capped at 100 -----------------------------------------


def test_student_list_returns_more_than_100(client, db, admin_headers):
    sec = Section(name="3rd Year - CSE - A", academic_year="3rd Year")
    db.add(sec)
    db.flush()
    db.add_all(Student(name=f"S {i}", roll_number=f"21CSE{i:03d}", section_id=sec.id) for i in range(1, 131))
    db.commit()
    res = client.get("/students/", headers=admin_headers)
    assert res.status_code == 200
    assert len(res.json()) == 130
    assert res.json()[-1]["roll_number"] == "21CSE130"
    # Explicit paging still works.
    assert [s["roll_number"] for s in client.get("/students/?skip=10&limit=2", headers=admin_headers).json()] == [
        "21CSE011",
        "21CSE012",
    ]


def test_section_and_user_lists_return_more_than_100(client, db, admin_headers):
    db.add_all(Section(name=f"Sec {i}", academic_year="1st Year") for i in range(120))
    for i in range(110):
        make_user(db, f"prof_{i}", "x", "faculty")
    assert len(client.get("/sections/", headers=admin_headers).json()) == 120
    assert len(client.get("/users/", headers=admin_headers).json()) == 111  # 110 faculty + admin


# --- #2: email format --------------------------------------------------------


def test_student_import_rejects_bad_email(client, db, admin_headers):
    db.add(Section(name="3rd Year - CSE - A", academic_year="3rd Year"))
    db.commit()
    body = (
        "name,roll_number,email,section\n"
        "Kiran Kumar,21CSE902,kiran.kumar@@example,3rd Year - CSE - A\n"
        "Good Email,21CSE903,good.email@example.edu,3rd Year - CSE - A\n"
        "No Email,21CSE904,,3rd Year - CSE - A\n"
    )
    res = _csv(client, admin_headers, "/students/import", body).json()
    assert res["created_count"] == 2
    assert res["errors"] == ["Row 2 (21CSE902): invalid email 'kiran.kumar@@example'"]
    assert db.query(Student).filter(Student.roll_number == "21CSE902").count() == 0


def test_faculty_import_rejects_bad_email(client, db, admin_headers):
    body = (
        "username,full_name,password,email\n"
        "prof_gill,Prof. Harpreet Gill,Welcome@2026,harpreet.gill@example\n"
        "prof_rao,Prof. Rao,Welcome@2026,rao@example.edu\n"
    )
    res = _csv(client, admin_headers, "/users/import", body).json()
    assert res["created_count"] == 1
    assert res["errors"] == ["Row 2 (prof_gill): invalid email 'harpreet.gill@example'"]
    assert db.query(User).filter(User.username == "prof_gill").count() == 0


# --- #3: timetable times and clashes -----------------------------------------

TT_HEAD = "section,faculty,subject,day_of_week,start_time,end_time\n"


def _timetable_setup(db):
    a = Section(name="CSE - A", academic_year="3rd Year")
    b = Section(name="CSE - B", academic_year="3rd Year")
    db.add_all([a, b])
    make_user(db, "prof_iyer", "x", "faculty")
    make_user(db, "prof_reddy", "x", "faculty")
    db.commit()


def test_timetable_import_rejects_bad_times(client, db, admin_headers):
    _timetable_setup(db)
    body = TT_HEAD + (
        "CSE - A,prof_iyer,DS,Monday,2pm,3pm\n"
        "CSE - A,prof_iyer,DS,Monday,11:00,10:00\n"
        "CSE - A,prof_iyer,DS,Monday,10:00,10:00\n"
        "CSE - A,prof_iyer,DS,Monday,25:00,26:00\n"
        "CSE - A,prof_iyer,DS,Monday,9:00,10:00\n"
    )
    res = _csv(client, admin_headers, "/timetable/import", body).json()
    assert res["errors"] == [
        "Row 2 (CSE - A): start_time and end_time must be HH:MM in 24-hour time (got '2pm' - '3pm')",
        "Row 3 (CSE - A): end_time 10:00 must be after start_time 11:00",
        "Row 4 (CSE - A): end_time 10:00 must be after start_time 10:00",
        "Row 5 (CSE - A): start_time and end_time must be HH:MM in 24-hour time (got '25:00' - '26:00')",
    ]
    # 9:00 is accepted and stored as 09:00.
    assert [(s.start_time, s.end_time) for s in db.query(TimetableSlot).all()] == [("09:00", "10:00")]


def test_timetable_import_rejects_clashes_with_existing_and_in_file(client, db, admin_headers):
    _timetable_setup(db)
    first = TT_HEAD + "CSE - A,prof_iyer,DS,Monday,09:00,10:00\n"
    assert _csv(client, admin_headers, "/timetable/import", first).json()["created_count"] == 1

    body = TT_HEAD + (
        "CSE - A,prof_reddy,DBMS,Monday,09:30,10:30\n"  # section A busy 09:00-10:00
        "CSE - B,prof_iyer,DS,Monday,09:00,10:00\n"  # prof_iyer busy teaching A
        "CSE - B,prof_reddy,DBMS,Tuesday,11:00,12:00\n"  # fine
        "CSE - B,prof_reddy,OS,Tuesday,11:30,12:30\n"  # clashes with the row above (same file)
        "CSE - A,prof_reddy,DBMS,Monday,10:00,11:00\n"  # back-to-back is fine
    )
    res = _csv(client, admin_headers, "/timetable/import", body).json()
    assert res["created_count"] == 2
    assert res["errors"] == [
        "Row 2 (CSE - A): clashes with CSE - A DS on Monday 09:00-10:00",
        "Row 3 (CSE - B): prof_iyer already teaches CSE - A DS on Monday 09:00-10:00",
        "Row 5 (CSE - B): clashes with CSE - B DBMS on Tuesday 11:00-12:00",
    ]
