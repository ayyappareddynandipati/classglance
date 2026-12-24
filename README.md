# ClassGlance – Multi-face recognition attendance

ClassGlance is a full-stack web app that takes a whole classroom's attendance from one webcam frame: it finds every face in the picture, matches each one to an enrolled student of that section, and marks them present. Admins manage students, sections, faculty and the timetable; faculty run attendance sessions; students follow their own attendance and request leave or corrections.

**Live demo:** https://classglance.vercel.app · **API docs:** https://classglance-api-inky.vercel.app/docs

**Try it** – the landing and sign-in pages have one-click demo buttons, no sign-up needed. The demo data moves with the calendar, so there are always recent sessions to look at:

| Click | You'll see |
|---|---|
| **Admin** | students, sections, faculty, timetable, analytics and the audit log; changes are blocked |
| **Faculty** | the live session screen and **Try on sample class photo**, which runs the real face recognition on a sample photo and saves nothing; past sessions and leave requests |
| **Student** | overall attendance against the 75% target, a per-subject breakdown, attendance history and leave/correction requests |

![Landing page](docs/screenshots/landing.png)

## Highlights

- **Whole class in one frame** – OpenCV's YuNet finds every face and SFace turns each one into a 128-number embedding; faces are matched to students in about 0.1–0.4 s per frame on a CPU, with no GPU or extra hardware.
- **Safe matching** – one student per face, best score first; faces smaller than 48 px need a stricter score and show *"Too far - move closer"* instead of risking a wrong student being marked present.
- **Teacher decides when the app is unsure** – a face that scores just under the match limit is shown to the teacher as *"Is this Ravi?"* with Yes and No. Nobody is marked until the teacher chooses Yes.
- **No photos kept** – enrolment stores only the embeddings, never the photos themselves.
- **Excel in, Excel out** – bulk import of sections, faculty, students and timetable from CSV or Excel (with downloadable templates), bulk face enrolment from a ZIP, and CSV/Excel attendance reports.
- **Role-based access** – admin, faculty and student logins with JWT; every API route checks the role, and faculty only see the sections assigned to them.
- **Tested** – 142 backend tests, 53 frontend tests, and a Playwright end-to-end suite with an automated accessibility (WCAG AA) check.
- **Responsive** – works on phones, so students can check their attendance anywhere.

| Admin dashboard | Student (phone) |
|---|---|
| ![Admin dashboard](docs/screenshots/admin-dashboard.png) | ![Student dashboard on a phone](docs/screenshots/student-mobile.png) |

This repository holds the whole project:

| Folder | What it is |
|---|---|
| `frontend/` | React frontend (Vite, Material UI) |
| `backend/` | The API: Python, FastAPI, SQLAlchemy and OpenCV face recognition |
| `samples/` | Ready-to-upload import files (see [Sample files](#sample-files)) |
| `tests/e2e/` | Playwright end-to-end, responsive, security and accessibility tests |
| `docs/` | [HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) (recognition pipeline and accuracy) and [PROJECT_MEMORY.md](docs/PROJECT_MEMORY.md) |

## Features

### Admin (`/admin`)
- **Students** – add, edit and delete students; enrol faces automatically with the camera (it takes 5 good photos by itself), from 3–5 uploaded photos or in bulk from a ZIP; import from CSV/Excel. Each student gets a login automatically.
- **Sections** – manage `Year - Branch - Section` records; import from CSV/Excel.
- **Faculty** – create or import faculty logins (the username is filled in from the name; every teacher starts with the same first password and must change it at the first login), assign them to sections, reset passwords.
- **Analytics** – attendance rates per section and subject, with a list of students below the threshold.
- **Timetable** – weekly slots per section, subject and faculty; imports check the times and refuse clashes.
- **Audit log** – who did what and when, filterable by action, text and date.

### Faculty (`/faculty`)
- **Live session** – pick the section and subject (today's timetable slots are one click away), start the webcam, and watch names appear as faces are recognised. Optional liveness check.
- **Session summary** – switch between Present and Absent lists, change any student's status by hand, and complete the session (absentees can be e-mailed).
- **Past sessions** – every session's log, exportable to CSV or Excel.
- **Requests** – approve or reject students' leave and correction requests.

### Student (`/student`)
- Overall attendance percentage against the 75% target, classes attended and total classes.
- Attendance by subject, and a history filterable by date, status and subject.
- **Request leave / correction** for a session, and follow its status.

## How face matching works

1. **Enrol** – the admin uploads 3–5 photos of a student. The largest face in each photo becomes a 128-number embedding; the photo is not stored.
2. **Detect** – during a session each webcam frame goes to the backend, where YuNet finds every face and 5 landmarks (eyes, nose, mouth corners).
3. **Embed** – each face is straightened using the landmarks, cropped to 112×112 and turned into an embedding by SFace.
4. **Match** – every face is compared with every enrolled student of the section by cosine similarity in one matrix operation. Pairs are accepted from the best score down, one student per face, above `0.363` (or `0.50` for faces under 48 px).
5. **Log** – matched students are marked Present once per session.
6. **Ask** – a face scoring from `0.30` up to its limit is sent to the teacher to confirm. The small face picture goes only to the teacher's screen and is not stored.

On three AI-made test photos (36 faces, no real people) this pipeline identified 33 faces correctly in a degraded copy, with 0 wrong matches. On an older photo set, since removed, it identified 74% against 42% for the earlier DeepFace version, in 0.1–0.4 s per photo instead of 7–15 s. These are small checks, not a benchmark. Details and limits: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md).

## Workflow

```
Admin:    import sections → import faculty → import students → enrol faces
          → import timetable
Faculty:  log in → pick today's class → start camera → review Present/Absent
          → complete session (absentees e-mailed) → export report
Student:  log in → check attendance → request leave or a correction
Faculty:  approve or reject requests
```

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite 7, Material UI 7, React Router 7, axios, react-webcam |
| Backend | Python 3.11, FastAPI, Uvicorn, SQLAlchemy 2, Alembic |
| Face recognition | OpenCV DNN: YuNet detector + SFace recogniser (ONNX, CPU only), NumPy |
| Auth, reports, e-mail | JWT (python-jose), PBKDF2-SHA256 (passlib), pandas, openpyxl, smtplib |
| Database | PostgreSQL (Neon) when hosted, SQLite locally |
| Testing | pytest (142 tests), Vitest + React Testing Library (53 tests), Playwright + axe-core, ruff, ESLint, Prettier |
| Hosting | Vercel (frontend and API), Neon (database), all on free plans; `render.yaml` also supports Render |

## Getting started

Requirements: Python 3.11 (see `backend/.python-version`), Node.js 22 (see `frontend/.nvmrc`) and Git.

```bash
git clone https://github.com/ayyappareddynandipati/classglance.git
cd classglance
```

### 1. Start the backend

```bash
cd backend
python -m venv venv
source venv/bin/activate              # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env                  # Windows: copy .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"   # paste the output as SECRET_KEY in .env

python app/create_initial_data.py     # creates the tables and the first admin
uvicorn app.main:app --reload --port 8000
```

With no `DATABASE_URL` the backend uses a local SQLite file. The first admin is `admin` / `admin123` locally; you must change the password at first login.

| Variable (`backend/.env`) | Needed? | What it does |
|---|---|---|
| `SECRET_KEY` | Yes | Signs login tokens. When hosted, the server refuses to start without a real one |
| `DATABASE_URL` | For hosting | Postgres URL (e.g. Neon). Empty = local SQLite file |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | For hosting | First admin account. Hosted, the password must be set and must not be `admin123` |
| `CORS_ORIGINS` | For hosting | Frontend URL(s), comma-separated |
| `DEMO_MODE`, `CRON_SECRET` | For the live demo | See [Deployment](#deployment) |
| `FACE_MATCH_THRESHOLD` | No | Match score needed (default `0.363`). Raise it if you see wrong matches |
| `FACE_REVIEW_THRESHOLD` | No | Lowest score that asks the teacher "Is this …?" (default `0.30`; `1` turns the questions off) |
| `SMTP_*` | No | E-mail settings. Without them, e-mails are written to the server log |

**Updating a local SQLite database made by an earlier version** (hosted deployments do this in the build):

```bash
alembic stamp c1d2e3f4a5b6   # only once, if the database was made by create_initial_data.py
alembic upgrade head
```

This update removes duplicate attendance rows (it keeps the first one per student and session) and rewrites stored face data in a safer format. Back up the database first. Students do not need to enrol again.

### 2. Start the frontend

```bash
cd frontend
npm install
cp .env.example .env    # VITE_API_URL=http://localhost:8000 (no trailing slash)
```

```bash
npm run dev       # dev server at http://localhost:5173
npm run build     # production build to dist/
npm run preview   # serve the production build
npm run lint      # ESLint
```

## Deployment

**Frontend (Vercel).** Set the Root Directory to `frontend` and add `VITE_API_URL=https://<your-service>.onrender.com`. Vite builds it into the bundle, so redeploy after changing it. `frontend/vercel.json` sends every path to `index.html`, so refreshing `/admin` or `/faculty` works.

**Backend.** The live backend runs on Vercel (`https://classglance-api-inky.vercel.app`, docs at `/docs`). Nothing in this repo runs the database migrations there, so run `alembic upgrade head` against the hosted database before deploying a version with new migrations.

**Backend on Render (alternative).** [`render.yaml`](render.yaml) is a Blueprint: Root Directory `backend`, Python 3.11.9, health check `/health`. The build runs the migrations (`alembic upgrade head`) and creates the first admin. Set `DATABASE_URL` (Neon), `ADMIN_PASSWORD` and `CORS_ORIGINS` (your Vercel URL); `SECRET_KEY` and `CRON_SECRET` are generated. The backend needs about 190 MB of RAM with the face models loaded and peaks near 370 MB while recognising a full photo, inside the free plan's 512 MB.

**Database (Neon).** Create a free project in the region closest to Render and copy the connection string (`postgresql://...neon.tech/neondb?sslmode=require`). Data survives backend restarts and redeploys. With Supabase instead, use the *Session pooler* string, because the direct connection is IPv6-only and Render can't reach it.

**Live demo (optional).** Set `DEMO_MODE=true` on Render and redeploy: the build creates three read-only demo accounts (`demo_admin`, `demo_faculty`, `DEMO001`), the "Demo - 3rd Year - CSE - A" section and four weeks of attendance (`python -m app.demo.seed`). Only turn the demo on for a database without real student data, because the demo admin can read everything.

**Keep-alive and daily refresh (optional).** On [cron-job.org](https://cron-job.org), create two free jobs:
- `GET https://<your-service>.onrender.com/health` every 10 minutes, so visitors don't wait for the server to wake. It skips the database, so a free Neon database can still sleep.
- `POST https://<your-service>.onrender.com/demo/refresh` once a day (e.g. 00:05 Asia/Kolkata) with the header `Authorization: Bearer <CRON_SECRET>`. It rebuilds only the demo data around today's date; nothing else is touched. Without a secret set, the route answers 404.

## Excel import formats

Each import reads the first sheet of a `.xlsx` file, or a `.csv`. Headers are not case-sensitive. Valid rows are saved, and each skipped row is reported with its row number and the reason.

| Import | Columns |
|---|---|
| Sections | `year`, `branch`, `section` → saved as "`year` - `branch` - `section`" |
| Faculty | `username`, `full_name`, `password`, `email`, `sections` (comma-separated section names, `all` for every section, blank for none) |
| Students | `name`, `roll_number`, `section` (an existing section name), plus `email` (optional, must be a valid address). Students sign in with their roll number as both username and first password |
| Timetable | `section`, `faculty` (username), `subject`, `day_of_week` (Monday…Sunday), `start_time`, `end_time` (24-hour `HH:MM`, end after start; no overlap with the same section's or the same teacher's classes) |
| Faces (ZIP) | one photo per student, named `<roll_number>.jpg` (or `.png`, `.webp`) |

### Sample files

`samples/` has working examples of each upload. Use one set per database. Import in this order: **Sections → Faculty → Students → Faces → Timetable**.

1. **Quick start** (`samples/*.csv` / `*.xlsx` + `faces.zip`) – 2 sections, 3 faculty, 6 students, 4 timetable slots; `faces.zip` enrols 5 of the students so you can try recognition straight away.
2. **Full class** (`samples/full-class/`) – 3 sections, 5 faculty, 106 students and a full week's timetable (46 slots).
3. **Error tests** (`samples/invalid/`) – files with deliberate mistakes (missing fields, bad e-mails, unknown sections, `2pm` times, clashing slots) to see how the app reports them.

All names and e-mails are made up (`example.com`, `example.edu`). [samples/README.md](samples/README.md) lists what each file creates.

## Project structure

```
backend/
├── app/
│   ├── main.py                # FastAPI app, CORS, routers, /health
│   ├── api/                   # auth, users, sections, students, attendance, timetable,
│   │                          # audit, demo; deps.py checks roles and section access
│   ├── core/                  # config (.env, hosted-secret checks), database, security (JWT, hashing)
│   ├── models/                # SQLAlchemy models
│   ├── schemas/               # Pydantic request/response schemas
│   ├── services/              # face_recognition, embeddings (matching), attempt_limit, liveness,
│   │                          # spreadsheet, audit, email
│   ├── ml_models/             # YuNet + SFace ONNX models
│   ├── demo/                  # demo seed and sample class photo
│   └── create_initial_data.py # tables + first admin
├── alembic/                   # database migrations
├── scripts/evaluate_faces.py  # accuracy check on the photos in test/
└── tests/                     # pytest suite
frontend/src/
├── App.jsx                    # routes (dashboards load on demand), role-protected pages
├── api/                       # axios client with JWT, read-only demo handling
├── context/AuthContext.jsx    # multi-role and demo sessions
├── pages/                     # Landing, Login, AdminDashboard, FacultyDashboard, StudentDashboard
├── features/                  # tabs and dialogs per role (admin, faculty, student)
├── components/                # layout (Navbar, PageHeader), common, PrivateRoute
├── hooks/usePageTitle.js      # per-page browser titles
└── utils/                     # sessionManager, csvDownload, dateRange
samples/                       # example import files for every upload
tests/e2e/                     # Playwright tests; start-backend.mjs runs a throwaway local database
test/                          # group photos for the accuracy check
render.yaml                    # Render Blueprint for the backend
backend/api/index.py           # entry point for running the backend on Vercel (live; its settings are not in this repo)
```

## Backend API

Interactive docs are at `/docs` on the backend.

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
| Audit | `GET /audit-logs/` (filters: `action`, `search`, `start_date`, `end_date`) |

List endpoints return every row unless `skip`/`limit` are given.

## Tests

```bash
# Backend: 142 tests (auth, roles, CRUD, imports, attendance, matching, demo,
# hosted-secret checks, health, real YuNet + SFace models)
cd backend
pip install -r requirements-test.txt
ruff check .
pytest -q
python scripts/evaluate_faces.py      # accuracy check on the photos in test/

# Frontend: 53 tests (Vitest + React Testing Library)
cd frontend
npm run lint
npm test

# End-to-end, from the project root: starts its own throwaway backend and frontend
npm install
npx playwright install chromium
npx playwright test --project=chromium
```

Backend tests use an in-memory SQLite database; most stub the face service, and `test_face_service.py` runs the real models on a photo from `test/`. The Playwright suite never touches a real database. CI runs ruff, pytest, ESLint, Prettier, Vitest and the production build on every push and pull request.

## Known limitations

- **E-mail needs SMTP settings.** Without `SMTP_*`, present/absent notices and password-reset codes are written to the server log instead of sent. Render's free plan may block outbound SMTP.
- **The sign-in limit is per network address**, so someone who keeps switching addresses gets more guesses. New accounts start with a simple password (students: their roll number). The backend refuses everything until it is changed, but whoever signs in first can choose the new password, so ask people to sign in soon after you create their account.
- **The free backend sleeps** after 15 minutes idle; the first request then takes about a minute (the keep-alive job above prevents this).
- **Recognition needs decent light and faces at least about 48 px tall.** Smaller faces get a stricter threshold and a *"Too far - move closer"* label rather than a guess.
- The demo's sample class photo is AI-generated and its five students are enrolled from that same photo, so their confidence scores look higher than in a real classroom.

## Access control

Password guessing is limited: 10 wrong tries per account and network address block sign-in for 15 minutes. A reset code stops working after 5 wrong tries, and an account gets at most 5 codes an hour. The counts are kept in the database, so a restart does not clear them.

Login returns a JWT (30 minutes for normal accounts, one day for demo accounts). The frontend keeps a session per role in `localStorage` and sends `Authorization: Bearer <token>` on every request; an expired token returns you to the login page. Hosted, the server refuses to start without a real `SECRET_KEY`.

| Who | Can do |
|---|---|
| Not logged in | Landing and login pages; `POST /auth/token`, `/auth/demo-login` (demo on), `/auth/request-otp`, `/auth/reset-password-otp`; `GET /health`, `/health/db` |
| Student | Only their own attendance, subject summary, sessions and requests |
| Faculty | Sessions, recognition, overrides, reports and requests **for their assigned sections only** |
| Admin | Everything: students, faces, sections, faculty, timetable, analytics, audit log |
| Demo accounts | Read only: the backend refuses every change from an `is_demo` account |

These rules are enforced in `backend/app/api/deps.py` and on each route in `backend/app/api/`.

## Project status

**Latest changes (22 December 2026)**
- Login and reset-code guessing limits.
- One attendance row per student and session, enforced by the database.
- Face data stored as plain numbers instead of pickle.
- The teacher confirms faces the app is not sure about.
- Landing page in simpler words, bigger demo buttons, day/month/year dates, and an API docs link that follows the backend address.

**Next**
- [ ] Before deploying: back up the database and run `alembic upgrade head` against it (see [Deployment](#deployment)).
- [ ] Test live sessions in a real classroom with a webcam.

## Author

**Ayyappa Reddy Nandipati** – [Portfolio](https://ayyappareddy.vercel.app) · [LinkedIn](https://www.linkedin.com/in/ayyappareddynandipati/)

Licensed under the [MIT License](LICENSE).
