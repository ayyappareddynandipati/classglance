# ClassGlance live demo (ExamGrid-style) — design

## Why
Recruiters should see ClassGlance working in under a minute: one click into Admin, Faculty or
Student with realistic data, and, most importantly, real face recognition running on a class photo.
Today's demo is browser-only fake data (`frontend/src/utils/demoData.js`) and blocks recognition.
Reference: ExamGrid (`ExamSeating-final`: `backend/utils/demoData.js`, `routes/demoRoutes.js`,
read-only check in `middleware/auth.js`).

## Goals
- Real backend demo accounts (admin, faculty, student) with seeded demo data.
- Server-enforced read-only: demo users can read everything, change nothing.
- Faculty demo can run real YuNet + SFace recognition on a sample class photo (or an uploaded
  photo); results are shown, nothing is saved.
- Demo data stays fresh: a key-protected refresh rebuilds it around "today".

## Non-goals / anti-goals
- No saving attendance from the demo (option C was rejected: visitors would corrupt the data).
- No real people's faces in the demo (`test/` politician photos and `samples/faces.zip` stay out).
- Never enable demo mode on a deployment that holds real data: the demo admin is a real admin
  role and can read everything in that database.
- Nothing is pushed to GitHub; all work stays local.

## Approaches (picked: B)
- A. Polish the browser-only demo — cheapest, but never shows recognition.
- **B. Real backend demo like ExamGrid, plus a no-save recognition preview — picked:** shows the
  actual AI working; read-only enforced by the server.
- C. Like B but demo attendance really saves — rejected (demo data drifts/gets messed up).

## Design
**Backend**
- Settings: `DEMO_MODE` (env, default off) and `DEMO_REFRESH_KEY` (env, unset = refresh route 404).
- `User.is_demo` (int, default 0) + Alembic migration.
- Read-only: `get_current_user` rejects demo users on any method other than GET/HEAD/OPTIONS,
  except `POST /attendance/demo-preview`, with HTTP 403 and body
  `{"detail": "This is a read-only demo. Changes are turned off.", "readOnly": true}`.
- `POST /auth/demo-login` (404 unless `DEMO_MODE`): returns a session (token, username, full_name,
  role) for each of the three demo users, so the frontend can switch roles without more calls.
  Demo users get a random unusable password; the password routes refuse demo users.
- `POST /attendance/demo-preview` (staff, 404 unless `DEMO_MODE`): takes an image, runs the same
  detection + matching as `/attendance/recognize` against the demo section, returns the same
  `{"faces": [...]}` shape, and writes nothing (no session, no logs, no emails).
  Share the matching code with `/recognize` instead of copying it.
- `app/demo/seed.py` `refresh_demo_data(today)`: idempotent; deletes all demo-owned rows, then
  creates the three demo users, one demo section, 5 students (one per face found in the
  AI-generated class photo, enrolled with an original + flipped embedding), demo_student linked to
  one of them, faculty assigned to the section, a weekly timetable, ~4 weeks of sessions and logs
  ending yesterday (mostly present, some late/absent, varied per student), two attendance requests
  and some audit log rows. Runnable as `python -m app.demo.seed`.
- `POST /demo/refresh` with header `X-Demo-Key` (constant-time compare; 401 wrong key;
  409 if already running) calls `refresh_demo_data`.
- The AI class photo (`test/Gemini_Generated_Image_sikz4psikz4psikz.png`, 5 faces) is copied,
  re-encoded as a JPEG, into `backend/app/demo/` (for seeding) and `frontend/public/demo/`
  (the sample photo the button sends).

**Frontend**
- `enterDemo` calls `/auth/demo-login` and stores the three real sessions with `readOnly: true`;
  the fake `demoAxiosAdapter` and its in-memory data are removed (keep `READ_ONLY_DEMO_EVENT`).
- The existing 403 `readOnly` toast, demo banner, role switch and Exit Demo stay.
- Faculty attendance page, demo only: a "Try on sample class photo" button sends the bundled photo
  to `/attendance/demo-preview`; uploads/captures in demo also go to the preview endpoint. The
  results reuse the existing face-box display, with a "Preview only — nothing was saved" note.

**Ops / docs**
- `render.yaml` and README: how to run a separate demo deployment (`DEMO_MODE=true`,
  `DEMO_REFRESH_KEY`, run the seed after migrations, daily cron to `/demo/refresh`).

## Tests
Backend: read-only block (and the preview exception), demo-login 404 when off, preview writes no
rows, refresh key checks, seed is idempotent. Frontend: `enterDemo` uses the API; demo attendance
page shows the sample-photo button. All existing tests keep passing.

## Known limitation
Enrolment and the sample photo come from the same AI image, so demo confidence scores are very
high. A second AI photo of the same "students" would make it more realistic later.

## Left to the builder
Demo names/roll numbers, exact timetable, attendance pattern, file layout inside `app/demo/`.
