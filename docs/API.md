# Backend API

Interactive docs are at `/docs` on the backend: https://classglance-api-inky.vercel.app/docs

## Endpoints

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/token`, `/auth/demo-login`, `/auth/request-otp`, `/auth/reset-password-otp` |
| Health & demo | `GET /health`, `GET /health/db`, `POST /demo/refresh` |
| Users (faculty) | `GET/POST /users/`, `DELETE /users/{id}`, `PUT /users/{id}/sections`, `POST /users/import`, `/users/change-password`, `/users/{id}/reset-password` |
| Sections | `GET/POST /sections/`, `GET/PUT/DELETE /sections/{id}`, `POST /sections/import` |
| Students | `GET/POST /students/`, `PUT/DELETE /students/{id}`, `POST /students/import`, `GET /students/import-template`, `POST /students/face-check` (checks one camera picture, stores nothing), `POST /students/{id}/enroll`, `DELETE /students/{id}/embeddings`, `POST /students/enroll-zip` |
| Timetable | `GET/POST /timetable/`, `DELETE /timetable/{id}`, `POST /timetable/import` |
| Attendance | `POST /attendance/recognize`, `/demo-preview`, `/manual`, `/session/{id}/complete`, `/alerts/low-attendance`; `GET /attendance/sessions`, `/logs/{id}`, `/register`, `/analytics`, `/export/{id}` |
| Requests & own data | `GET/POST /attendance/requests`, `PUT /attendance/requests/{id}`, `GET /attendance/my-logs`, `/my-summary`, `/my-sessions` |
| Audit | `GET /audit-logs/` (filters: `action`, `actor`, `search`, `start_date`, `end_date`) |

List endpoints return every row unless `skip`/`limit` are given. The audit log returns the newest 100 rows (`limit` goes up to 500).

## Access control

| Who | Can do |
|---|---|
| Not logged in | Landing, login and privacy pages; `POST /auth/token`, `/auth/demo-login` (demo on), `/auth/request-otp`, `/auth/reset-password-otp`; `GET /health`, `/health/db` |
| Student | Only their own attendance, subject summary, sessions and requests; never the student list |
| Faculty | Students, sessions, recognition, overrides, reports and requests **for their assigned sections only** |
| Admin | Everything: students, faces, sections, faculty, timetable, analytics, audit log |
| Demo accounts | Read only, and only the demo class: the backend refuses every change from an `is_demo` account and leaves real data out of every answer |

These rules are enforced in `backend/app/api/deps.py` and on each route in `backend/app/api/`.

## Login and limits

Login returns a JWT (30 minutes for normal accounts, one day for demo accounts). The frontend keeps a session per role in `localStorage` and sends `Authorization: Bearer <token>` on every request; an expired token returns you to the login page. A demo login is kept in `sessionStorage` instead, so it ends when the tab is closed and never touches a real login. Hosted, the server refuses to start without a real `SECRET_KEY`.

Password guessing is limited: 10 wrong tries per account and network address block sign-in for 15 minutes. A reset code stops working after 5 wrong tries, and an account gets at most 5 codes an hour. The counts are kept in the database, so a restart does not clear them.
