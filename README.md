# ClassGlance: Multi-Face Recognition Attendance System

Marks a whole classroom's attendance from one webcam frame by recognising multiple faces at once, with dashboards for Admin, Faculty and Students.

[![CI](https://github.com/ayyappareddynandipati/classglance/actions/workflows/ci.yml/badge.svg)](https://github.com/ayyappareddynandipati/classglance/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![MUI](https://img.shields.io/badge/MUI-7-007FFF?logo=mui&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-YuNet%20%2B%20SFace-5C3EE8?logo=opencv&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)

**Live demo:** [smartattend-mu.vercel.app](https://smartattend-mu.vercel.app) · **API docs:** [smartattend-api-7563.onrender.com/docs](https://smartattend-api-7563.onrender.com/docs)

> The backend runs on Render's free plan. If the site is slow to respond at first, the server is waking up; give it about a minute.

<!-- TODO: record a 20–30 s GIF of a Faculty session recognising faces and save it as docs/demo.gif, then uncomment: -->
<!-- ![ClassGlance demo](docs/demo.gif) -->

| Admin dashboard | Faculty live session | Student dashboard |
|---|---|---|
| TODO: `docs/screenshots/admin-dashboard.png` | TODO: `docs/screenshots/faculty-session.png` | TODO: `docs/screenshots/student-dashboard.png` |

## Problem → Solution

- **Problem:** Roll calls in large classes waste time and allow proxy attendance, and biometric devices need extra hardware.
- **Solution:** Faculty point an ordinary webcam at the class. ClassGlance detects every face, matches each one to enrolled students in that section, and logs them as present with a confidence score.
- **Result:** Attendance is recorded per session, students can see their own records, and Faculty can download CSV/Excel reports.

## Features

- **Public Landing & 1-Click Read-Only Live Demo:** Unauthenticated visitors see a public product landing page (`/`) and can launch an instant read-only live preview as **Admin**, **Faculty**, or **Student** (client-side in-memory demo adapter with role switcher, demo banner, and blocked writes).
- **Multi-face recognition:** OpenCV's YuNet finds every face and SFace turns each one into a 128-number embedding. Faces are matched to students by cosine similarity, one student per face, in about 0.1–0.4 s per class photo on a CPU. See [How it works](docs/HOW_IT_WORKS.md).
- **Safe matching:** faces under 48 px need a stricter score and show *"Too far - move closer"* instead of risking a wrong student being marked present.
- **Bulk Onboarding & Templates:** Bulk CSV/Excel imports with downloadable `.xlsx` templates for **Students**, **Sections** (`Year - Branch - Section`), **Faculty**, and **Timetable**, plus bulk face ZIP enrolment (`samples/` has a quick-start set with faces, a 106-student `full-class/` set and `invalid/` files for error testing).
- **Role-based access & Filters:** JWT multi-role sessions; Admin, Faculty and Student dashboards with filters across Students, Sections, Faculty, Timetable, Analytics, Audit Logs, Past Sessions, Leave/Correction Requests, and Student logs.
- **Attendance sessions & Quick Overrides:** Subject-linked sessions with Present/Absent views, 1-click attendance status toggles, and automatic Excel/CSV exports.
- **E-mail notifications:** students are e-mailed when marked present, and absent students when a session is completed (SMTP, optional).

> For a concise technical changelog & low-token architecture cheat sheet for future development sessions, see [docs/PROJECT_MEMORY.md](docs/PROJECT_MEMORY.md).

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 7, Material UI 7, React Router 7, Axios, react-webcam |
| Backend | Python 3.11, FastAPI, Uvicorn, SQLAlchemy, PostgreSQL (Neon) or SQLite locally |
| Auth | JWT (python-jose), PBKDF2-SHA256 password hashing (passlib) |
| Face recognition | OpenCV DNN: YuNet detector + SFace recognizer (ONNX, CPU only, no TensorFlow), NumPy |
| Reports & e-mail | pandas, openpyxl, smtplib |
| Quality | pytest, Vitest, React Testing Library, ruff, ESLint, Prettier, GitHub Actions |

## Architecture

```mermaid
flowchart LR
    subgraph Browser["React + Vite"]
        UI["Admin / Faculty / Student dashboards"]
        Cam["Webcam capture"]
    end

    subgraph API["FastAPI backend"]
        Auth["/auth, /users"]
        Mgmt["/sections, /students, /timetable, /audit-logs"]
        Att["/attendance (recognize, analytics, requests, export)"]
        Face["Face service: YuNet detect → SFace embed → cosine similarity + liveness"]
        Mail["E-mail service (SMTP)"]
    end

    DB[("Postgres / SQLite: users, sections, students, embeddings, attendance_logs")]

    UI -- "JWT via Axios" --> Auth
    UI --> Mgmt
    Cam -- "frame" --> Att
    Mgmt -- "enrol images" --> Face
    Att --> Face
    Auth --> DB
    Mgmt --> DB
    Att --> DB
    Att -- "present / absent" --> Mail
```

## API Endpoints

Interactive docs are at `/docs` when the backend is running.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/token` | Public | Log in (form data) and get a JWT |
| POST | `/auth/demo-login` | Public, demo only | Sessions for the three read-only demo accounts (404 unless `DEMO_MODE=true`) |
| POST | `/demo/refresh` | `Authorization: Bearer <CRON_SECRET>` (or the older `X-Demo-Key` header) | Rebuild the demo data around today (404 unless `CRON_SECRET` or `DEMO_REFRESH_KEY` is set) |
| GET | `/health` | Public | Liveness for Render and keep-alive pings; no database query |
| GET | `/health/db` | Public | Runs `SELECT 1`; 503 if the database is unreachable |
| POST | `/auth/forgot-password`, `/auth/reset-password` | Public | Request e-mail OTP & reset forgotten password |
| POST | `/users/`, `/users/bulk-import`, `/users/bulk-template` | Admin | Create faculty users, bulk CSV/XLSX import, download template |
| GET, PUT, DELETE | `/users/` | Admin | List users, update sections/details, delete user |
| POST | `/users/change-password`, `/users/{user_id}/reset-password` | Logged in / Admin | Change own password or reset another user's password |
| POST, GET, PUT, DELETE | `/sections/`, `/sections/bulk-import`, `/sections/bulk-template` | Admin / Logged in | Manage sections (`Year - Branch - Section`) & bulk import |
| POST, GET, PUT, DELETE | `/students/`, `/students/bulk-import`, `/students/bulk-template` | Admin / Logged in | Manage students, auto-create logins, bulk CSV/XLSX import |
| POST | `/students/{id}/enroll`, `/students/bulk-enroll-zip` | Admin | Enrol student face(s) via photos or ZIP archive |
| POST, GET, DELETE | `/timetable/`, `/timetable/bulk-import`, `/timetable/bulk-template` | Admin / Logged in | Manage class schedules per section, subject & faculty |
| GET | `/audit-logs/` | Admin | Filtered audit trail (`action`, `search`, `start_date`, `end_date`) |
| POST | `/attendance/recognize` | Faculty, Admin | Recognise faces in a frame (optional liveness) & mark attendance |
| POST | `/attendance/demo-preview` | Faculty, Admin, demo only | Recognise faces against the demo class and save nothing |
| POST | `/attendance/override`, `/attendance/session/{session_id}/complete` | Faculty, Admin | Manual status overrides, complete session & email absentees |
| GET | `/attendance/sessions`, `/attendance/logs/{id}`, `/attendance/analytics`, `/attendance/export/{id}` | Faculty, Admin | Session history, logs, defaulter analytics & CSV/XLSX export |
| POST, GET | `/attendance/requests`, `/attendance/my-logs`, `/attendance/my-summary`, `/attendance/my-sessions` | Student / Faculty | Leave/correction requests, subject breakdown & student logs |

## Getting Started

**Prerequisites:** Python 3.11 (see `backend/.python-version`), Node.js 22 (see `frontend/.nvmrc`), Git

```bash
git clone https://github.com/ayyappareddynandipati/classglance.git
cd classglance
```

**1. Backend**

```bash
cd backend
python -m venv venv
source venv/bin/activate              # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env                  # Windows: copy .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"   # paste the output as SECRET_KEY in .env

python app/create_initial_data.py     # creates tables and the first admin
uvicorn app.main:app --reload --port 8000
```

`backend/.env.example`:

| Variable | Needed? | What it does |
|---|---|---|
| `SECRET_KEY` | Yes | Signs login tokens |
| `DATABASE_URL` | For hosting | Postgres URL (e.g. Neon). Empty = local SQLite file |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | For hosting | First admin account. Empty password = local default `admin123` |
| `CORS_ORIGINS` | For hosting | Frontend URL(s), comma-separated |
| `FACE_MATCH_THRESHOLD` | No | Match score needed (default 0.363). Raise it if you see wrong matches |
| `SMTP_*` | No | E-mail settings. Without them, e-mails are written to the server log |

**2. Frontend** (new terminal)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and log in with the local default admin `admin` / `admin123`, created by `create_initial_data.py`. You'll be asked to change the password on first login. To use a different backend URL, set `VITE_API_URL` (see `frontend/.env.example`).

## How It Works

1. **Enrol:** the admin uploads 3–5 photos of a student. The largest face in each photo is turned into a 128-number *embedding* and saved. The photo itself isn't stored.
2. **Detect:** during a session, each webcam frame goes to the backend, where **YuNet** finds every face and its 5 landmarks (eyes, nose, mouth corners).
3. **Recognise:** each face is straightened using the landmarks, cropped to 112×112 and turned into an embedding by **SFace**.
4. **Match:** each face is compared with every enrolled student in the section by cosine similarity, in one matrix operation. Pairs are accepted from the best score down, one student per face, above 0.363 (or 0.5 for faces under 48 px).
5. **Log:** matched students are marked Present once per session. *Complete session* lists the absentees and can e-mail them.

On the test photos the new pipeline found 61 faces (the old DeepFace version found 50), identified 74% of them correctly in a degraded copy (old: 42%) with **0 wrong matches**, and runs in 0.1–0.4 s per photo instead of 7–15 s. Full details and limits: **[docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md)**.

## Testing

```bash
# Backend: 90 pytest tests (auth, roles, users, sections, students, attendance, timetable, audit, enhancements, live demo, matching, real face models)
cd backend
pip install -r requirements-test.txt
ruff check .
pytest -q
python scripts/evaluate_faces.py      # accuracy check on the photos in test/

# Frontend: 39 Vitest + React Testing Library tests (6 files: Login, PrivateRoute, sessionManager, AuthContext demo flow, demo hosting, Enhancements)
cd frontend
npm run lint
npm test
```

Backend tests use an in-memory SQLite database. Most stub the face service, and `test_face_service.py` runs the real YuNet + SFace models on a photo from `test/`. CI runs all of this, plus Prettier and `npm run build`, on every push and pull request.

## Deployment (free)

| Part | Host | Free tier notes |
|---|---|---|
| Frontend | **Vercel** | Static React build over HTTPS, which the webcam needs |
| Backend | **Render** free web service | 512 MB RAM; this backend peaks at about 250 MB. Sleeps after 15 min idle, and the first request then takes about a minute |
| Database | **Neon** free Postgres | 1 GB storage; data survives backend restarts |

**1. Database: Neon (recommended) or Supabase**
1. Sign up at [neon.com](https://neon.com) and create a project (pick the region closest to your Render region).
2. Copy the **connection string** (`postgresql://...neon.tech/neondb?sslmode=require`).

Using Supabase instead? In **Connect**, copy the **Session pooler** string (`postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`). Don't use the "Direct connection": it is IPv6-only and Render can't reach it.

**2. Backend: Render**
1. On [render.com](https://render.com), choose **New → Blueprint** and connect this repo. Render reads [`render.yaml`](render.yaml).
2. When asked, paste `DATABASE_URL` (from Neon), choose an `ADMIN_PASSWORD`, and set `CORS_ORIGINS` to your Vercel URL (you can fill this in after step 3 and redeploy). `SECRET_KEY` is generated for you.
3. Deploy, then open `https://<your-service>.onrender.com/docs` to check it's running.

To set it up by hand instead: **New → Web Service**, Root Directory `backend`, Build Command `pip install -r requirements.txt && alembic upgrade head && python app/create_initial_data.py`, Start Command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, and the same environment variables plus `PYTHON_VERSION=3.11.9`.

**3. Frontend: Vercel**
1. On [vercel.com](https://vercel.com), choose **Add New → Project** and import this repo.
2. Set **Root Directory** to `frontend` (Vercel detects Vite), and add the environment variable `VITE_API_URL=https://<your-service>.onrender.com`.
3. Deploy. `frontend/vercel.json` already rewrites all routes to `index.html`, so refreshing `/admin` or `/faculty` works.
4. Put the Vercel URL in this README's **Live demo** line, in the repo's **About → Website** field, and in Render's `CORS_ORIGINS`.

> Before a demo, open the backend URL once so Render wakes it up.

**4. Live demo**

The **Try the live demo** buttons sign visitors in to three real, read-only demo accounts (Admin, Faculty, Student). The backend refuses every change they try. Demo Faculty can press **Try on sample class photo** to run the real YuNet + SFace models on an AI-generated class photo: names and boxes appear, and nothing is saved.

1. On the Render service set `DEMO_MODE=true`. `CRON_SECRET` is generated by the Blueprint (or set it to a long random value: `python -c "import secrets; print(secrets.token_urlsafe(32))"`). Then **Manual Deploy → Deploy latest commit**. The build creates the demo data (`python -m app.demo.seed`).
   Only turn the demo on for a deployment without real student data: the demo admin can read everything in the database. Your own `admin` login keeps working alongside the demo.
2. On [cron-job.org](https://cron-job.org) (free), create two jobs:
   - **Daily refresh** — `POST https://<your-service>.onrender.com/demo/refresh`, once a day (e.g. 00:05 Asia/Kolkata), with request header `Authorization: Bearer <your CRON_SECRET>`. It rebuilds the demo class with four weeks of attendance ending yesterday.
   - **Keep awake** — `GET https://<your-service>.onrender.com/health` every 10 minutes (it skips the database, so a free Neon database can still sleep), so visitors don't wait a minute for the free server to wake. One always-on service fits in Render's 750 free hours a month.

**5. Check it (2 minutes)**
1. `https://<your-service>.onrender.com/docs` opens.
2. On the Vercel site, click **Try the live demo → Admin**, then switch to **Faculty** and **Student** from the banner; each shows data.
3. As Faculty, press **Try on sample class photo**: five names appear.
4. Try any change (for example, add a section): you see the read-only message.
5. In cron-job.org, run the refresh job once by hand: it should report status 200.

The five demo students are enrolled from the same AI photo the sample button uses, so their confidence scores look higher than in a real classroom.

## Folder Structure

```
classglance/
├── .github/workflows/ci.yml   # Lint, test and build on push / PR
├── backend/
│   ├── app/
│   │   ├── api/               # auth, users, sections, students, attendance, timetable, audit, deps
│   │   ├── core/              # config (.env), database, security (JWT, hashing)
│   │   ├── models/            # SQLAlchemy models
│   │   ├── schemas/           # Pydantic schemas
│   │   ├── ml_models/         # YuNet + SFace ONNX models
│   │   ├── services/          # face_recognition, embeddings, liveness, spreadsheet, audit, email
│   │   ├── create_initial_data.py
│   │   ├── init_db.py
│   │   └── main.py            # FastAPI app, CORS, routers
│   ├── alembic/               # Database migrations
│   ├── scripts/               # evaluate_faces.py accuracy check
│   ├── tests/                 # pytest suite
│   ├── .env.example
│   ├── requirements.txt
│   ├── requirements-test.txt
│   └── ruff.toml
├── frontend/
│   ├── src/
│   │   ├── __tests__/         # Vitest + RTL tests
│   │   ├── api/               # Axios client with JWT + read-only demo adapter
│   │   ├── components/        # layout, common (DemoRolePicker, AnalyticsView), PrivateRoute
│   │   ├── context/           # AuthContext (multi-role + demo sessions)
│   │   ├── features/          # Role-specific tabs & dialogs (admin, faculty, student)
│   │   ├── pages/             # Landing, Login, Admin, Faculty, Student dashboards
│   │   ├── styles/
│   │   └── utils/             # sessionManager.js, demoData.js, csvDownload.js, dateRange.js
│   ├── .env.example
│   ├── vercel.json
│   └── package.json
├── docs/
│   ├── HOW_IT_WORKS.md        # Pipeline, matching rules, accuracy results
│   └── PROJECT_MEMORY.md      # Concise feature & file map for fast session onboarding
├── samples/                   # Quick-start + full-class (106 students) import files, faces.zip, invalid/ test files
├── render.yaml                # Render Blueprint for the backend
├── test/                      # Sample group photos for the accuracy check
├── PRD                        # Product requirements document
└── LICENSE
```

## Future Improvements

- **RTSP / IP classroom camera streams:** Support network CCTV/IP streams in addition to browser webcams.
- **Automated defaulter digests:** Scheduled weekly e-mail summaries to HODs/parents for students below the attendance threshold.
- **Bundle optimization:** Reduce remaining MUI/chart vendor chunk sizes below 500 kB (dashboards are already lazy-loaded).

## Author

**Ayyappa Reddy Nandipati**, Full Stack Developer · ServiceNow CSA & CAD
[Portfolio](https://ayyappareddy.vercel.app) · [LinkedIn](https://www.linkedin.com/in/ayyappareddyn) · [ayyappareddynandipati@gmail.com](mailto:ayyappareddynandipati@gmail.com)

Licensed under the [MIT License](LICENSE).
