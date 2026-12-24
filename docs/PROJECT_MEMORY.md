# ClassGlance — Quick Reference & Change Summary

> Read this file first in future sessions to understand the current codebase, implemented features, constraints, and verification commands without scanning the full repo.

## About the Project
ClassGlance takes a whole class's attendance from one camera picture: it finds every face, matches each one to an enrolled student of the section, and marks them present. Admins manage students, sections, faculty and the timetable; faculty take attendance; students follow their own attendance and send requests.

| Part | Tech stack |
|---|---|
| Frontend | React 19, Vite 7, Material UI 7, React Router 7, axios, react-webcam |
| Backend | Python, FastAPI, SQLAlchemy 2, Alembic |
| Face recognition | OpenCV: YuNet finds faces, SFace turns each into 128 numbers (CPU only) |
| Database | PostgreSQL (Neon) when hosted, SQLite locally |
| Login | JWT, PBKDF2-SHA256 password hashes |
| Tests | pytest (142), Vitest (53), Playwright + axe |
| Hosting | Vercel (frontend and backend, `classglance-api-inky.vercel.app`), Neon (database) |

## 1. Repository Layout
- **`backend/app/api/`**: `auth.py`, `users.py`, `sections.py`, `students.py`, `attendance.py`, `timetable.py`, `audit.py`, `deps.py`
- **`backend/app/core/`**: `config.py`, `database.py`, `security.py`
- **`backend/app/models/models.py`** & **`backend/app/schemas/`**: SQLAlchemy models & Pydantic schemas (`auth`, `users`, `sections`, `attendance`, `timetable`)
- **`backend/app/services/`**: `face_recognition.py` (YuNet+SFace), `embeddings.py` (storage, matching and unsure-face suggestions), `attempt_limit.py` (login and OTP limits), `liveness.py`, `spreadsheet.py` (shared CSV/XLSX parser + workbook builder), `audit.py`, `email_service.py`
- **`backend/alembic/`**: DB migrations (executed via `alembic upgrade head` in `render.yaml`)
- **`frontend/src/pages/`**: `Landing.jsx` (`/`), `Login.jsx` (`/login`), `AdminDashboard.jsx` (`/admin`), `FacultyDashboard.jsx` (`/faculty`), `StudentDashboard.jsx` (`/student`)
- **`frontend/src/features/admin/`**: `AnalyticsTab.jsx`, `AuditLogTab.jsx`, `BulkImportDialog.jsx`, `TimetableTab.jsx`
- **`frontend/src/features/faculty/`**: `AnalyticsTab.jsx`, `PastSessionsTab.jsx`, `RequestsTab.jsx`, `SessionSummaryDialog.jsx`, `UnsureFaces.jsx`
- **`frontend/src/features/student/`**: `LeaveRequestDialog.jsx`, `SubjectSummaryCard.jsx`
- **`frontend/src/components/`**: `layout/Navbar.jsx`, `layout/PageHeader.jsx`, `common/DemoRolePicker.jsx`, `common/AnalyticsView.jsx`, `common/BrandMark.jsx`, `common/EmptyState.jsx`, `common/Loader.jsx`, `PrivateRoute.jsx`, `ChangePassword.jsx`
- **`frontend/src/utils/`**: `demoData.js` (client-side read-only demo adapter), `sessionManager.js` (per-role sessions), `csvDownload.js`, `dateRange.js`
- **`samples/`**: Clean CSV + XLSX sample files + `faces.zip` for bulk testing (`students`, `sections`, `faculty`, `timetable`) without seeding full datasets into `backend/attendance.db`

## 2. Features Implemented Up to Now
- **Public Landing Page (`/`) & Read-Only Live Demo:** ExamGrid-style Hero + Workflow preview (`Landing.jsx`) and 1-click **Try Live Demo** buttons (`DemoRolePicker.jsx`) on `/` and `/login` for **Admin**, **Faculty**, and **Student**. Backed by real read-only demo accounts (ExamGrid-style, see `docs/superpowers/specs/2026-12-20-live-demo-design.md`):
  - `DEMO_MODE=true` turns on `POST /auth/demo-login`; demo users have `users.is_demo = 1`, cannot log in with a password or request an OTP.
  - `get_current_user` refuses every non-GET from a demo user with HTTP `403` `{ detail, readOnly: true }` (except `POST /attendance/demo-preview`); the frontend dispatches `classglance:read-only` to show a toast in `Navbar.jsx`.
  - `backend/app/demo/seed.py` (`python -m app.demo.seed`, or `POST /demo/refresh` with `X-Demo-Key`) rebuilds the demo class: 5 students from an AI-generated photo, timetable, 4 weeks of attendance, requests and audit rows. It only deletes demo-owned rows.
  - Demo faculty: **Try on sample class photo** (`frontend/public/demo/class-photo.jpg`) runs real recognition via `/attendance/demo-preview`, which saves nothing.
  - Shows a **Read-Only Demo Banner** below the navbar with 1-click role switching (`Admin` / `Faculty` / `Student`), a single **`Exit Demo`** header button (clears demo session and returns to `/`), and disabled password change.
  - `AuthContext.jsx` (`applySessionState`) preserves `readOnly`, `full_name`, and `first_login` on active sessions; verified via mocked tests in `Enhancements.test.jsx` and real `AuthProvider` tests in `AuthContext.demo.test.jsx` (with `testTimeout: 15000` in `vite.config.js`).
- **Section Naming & Assignments:** Sections formatted cleanly as `Year - Branch - Section` (e.g., `3rd Year - CSE - A`). Faculty accounts support `full_name` and assigned section lists; Faculty dashboard filters sections/subjects dynamically per assigned faculty & timetable.
- **Bulk CSV / Excel Imports & Templates:** Admin can bulk import **Students**, **Sections**, **Faculty**, and **Timetable** slots via `BulkImportDialog.jsx` + `spreadsheet.py`, and download pre-formatted `.xlsx` templates directly from the dialog. Bulk face ZIP enrolment (`POST /students/bulk-enroll-zip`) is also supported.
- **Admin Tabs & Filters:**
  - **Students:** Search, section/enrolment status filters, face enrolment, reset password, bulk import, bulk face ZIP.
  - **Sections:** Search, Year/Branch filters, view enrolled roster, bulk import.
  - **Faculty:** Search, section filter, `full_name` display, assigned section mapping, bulk import, reset password.
  - **Timetable:** Filters by section/faculty/day/search + bulk import.
  - **Analytics:** Defaulter threshold filter, section filter, attendance percentages.
  - **Audit Log (`AuditLogTab.jsx`):** Action filter, search (actor/target/details), Start/End date range (default last 30 days), human-readable action badges & formatted Target/Details/Timestamps.
- **Faculty Live Session & Management:**
  - **Live Camera Capture:** Fixed camera selection, Subject/Course selector populated from timetable for the selected section/faculty, strict session stop logic (prevents counting after stop).
  - **Right-Side Live Panel:** Defaults to Attendance Log and toggles to Students Detected / Total Logs on stat-card click with quick back navigation.
  - **Session Summary (`SessionSummaryDialog.jsx`):** Clickable Present/Absent tabs + fast 1-click status override (`Mark Present` / `Mark Absent` / `Mark All Present`) next to students (removed intrusive late-excused clutter).
  - **Past Sessions, Analytics & Requests:** Date/section/status filters across `PastSessionsTab`, `AnalyticsTab`, and `RequestsTab` (Approve/Reject leave or correction requests).
- **Student Dashboard & Leave Requests:**
  - Subject-wise attendance breakdown (`SubjectSummaryCard.jsx`), filtered log history (`status`, `start_date`, `end_date`), and `LeaveRequestDialog.jsx` with **Class Date** picker (`GET /attendance/my-sessions?date=...`) populating classes held on that date (or supporting advance leave when no class exists yet).
- **Navbar & Profile:** Displays `full_name` (fallback `username`), role-aware profile dialog + change password, and explicit 1-click Logout button in the header.
- **Login and OTP Limits (`attempt_limit.py`):** 10 wrong passwords per account and network address, then `429` for 15 minutes; a reset code dies after 5 wrong tries; 5 codes per hour. Counted in the `auth_attempts` table.
- **One Attendance Row per Student and Session:** unique rule `uq_attendance_student_session`; every write goes through `save_attendance()` in `attendance.py`.
- **Safer Face Data:** embeddings are stored as a model tag plus 32-bit floats, not pickle. Migration `d2e3f4a5b6c7` converts old rows and removes duplicate attendance rows (keeps the first).
- **Unsure Faces (`UnsureFaces.jsx`):** a score from `FACE_REVIEW_THRESHOLD` (0.30) up to the match limit asks the teacher *"Is this ...?"*. Yes marks Present through `/attendance/manual`; No marks nobody and does not ask about that student again in the session. The face picture is never stored.
- **Deployment Config:** Free-tier architecture (`Vercel` frontend and FastAPI backend + `Neon` Postgres; `render.yaml` is kept as an alternative and runs `alembic upgrade head` in its build).

## 3. What Is Next
- [ ] Try live attendance and the unsure-face questions with a real webcam (so far tested with photos).
- [ ] Before deploying the 2026-12-22 changes: back up the database, then run `alembic upgrade head` by hand against it. The live backend is on Vercel, which does not run migrations.
- [ ] The old Render address (`classglance-xtby.onrender.com`) answers 404. Point any cron-job.org jobs at the Vercel address.

## 4. Commands & Constraints
- **Git constraint:** NEVER run `git push` or create PRs unless explicitly asked (`feat/local-enhancements` stays local unless requested).
- **Keep DB clean:** Do not seed bulk sample rows directly into `backend/attendance.db`; use `samples/` or the demo seed (`python -m app.demo.seed`) on a demo-only database.
- **Backend checks** (from `backend/`):
  ```powershell
  py -3.12 -m ruff check .
  py -3.12 -m pytest -q
  ```
- **Frontend checks** (from `frontend/`):
  ```powershell
  npm run lint
  npm test
  npm run build
  ```
