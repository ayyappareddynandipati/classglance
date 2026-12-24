# ClassGlance

Take a whole classroom's attendance from one webcam frame, using face recognition.

[![CI](https://github.com/ayyappareddynandipati/classglance/actions/workflows/ci.yml/badge.svg)](https://github.com/ayyappareddynandipati/classglance/actions/workflows/ci.yml)

**Live demo:** https://classglance.vercel.app – one click, no sign-up. Pick **Admin**, **Faculty** or **Student**; it is read-only.

![Landing page](docs/screenshots/landing.png)

| Admin dashboard | Student (phone) |
|---|---|
| ![Admin dashboard](docs/screenshots/admin-dashboard.png) | ![Student dashboard on a phone](docs/screenshots/student-mobile.png) |

## Highlights

- **Whole class in one frame** – finds every face and matches it to a student in about 0.1–0.4 s on a CPU, with no GPU.
- **Safe matching** – one student per face, and stricter rules for small faces.
- **Teacher decides when the app is unsure** – it asks *"Is this Ravi?"* and marks nobody until the teacher says Yes.
- **No photos kept** – only 128 numbers per enrolment photo are stored. See the [Privacy page](https://classglance.vercel.app/privacy).
- **Excel in, Excel out** – bulk import of students, faculty, sections and timetable; CSV and Excel reports.
- **Three roles** – admin, faculty and student, checked by the backend on every request.

More: [how it works](docs/HOW_IT_WORKS.md) (features, face matching, accuracy, project structure) · [product requirements](docs/PRD.md)

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>(webcam or class photo)"]
    React["React site<br/>(Vercel)"]
    API["FastAPI<br/>(Vercel)"]
    Models["Face models<br/>YuNet + SFace (OpenCV)"]
    DB[("Neon<br/>PostgreSQL")]

    React -->|"loads the site"| Browser
    Browser -->|"JSON and photos, with a login token"| API
    API -->|"photo"| Models
    Models -->|"128 numbers per face"| API
    API <-->|"students, face numbers, attendance"| DB
```

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite 7, Material UI 7, React Router 7, axios, react-webcam |
| Backend | Python 3.12, FastAPI, Uvicorn, SQLAlchemy 2, Alembic |
| Face recognition | OpenCV DNN: YuNet detector + SFace recogniser (ONNX, CPU only), NumPy |
| Auth, reports, e-mail | JWT (python-jose), PBKDF2-SHA256 (passlib), pandas, openpyxl, smtplib |
| Database | PostgreSQL (Neon) when hosted, SQLite locally |
| Testing | pytest, Vitest + React Testing Library, Playwright + axe-core, ruff, ESLint, Prettier |
| Hosting | Vercel (website and API) and Neon (database), all on free plans |

## Quick start

You need Python 3.12, Node.js 22 and Git.

```bash
git clone https://github.com/ayyappareddynandipati/classglance.git
cd classglance/backend
python -m venv venv
source venv/bin/activate              # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env                  # Windows: copy .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"   # paste the output as SECRET_KEY in .env

python app/create_initial_data.py     # creates the tables and the first admin
uvicorn app.main:app --reload --port 8000
```

In a second terminal, from the project folder:

```bash
cd frontend
npm install
cp .env.example .env                  # Windows: copy .env.example .env
npm run dev                           # http://localhost:5173
```

Sign in as `admin` / `admin123` (local only); you must change the password at first login. Then import the ready-made files in [`samples/`](samples/README.md).

More: [deployment and settings](docs/DEPLOYMENT.md) · [API and access control](docs/API.md) · [Excel import formats](docs/IMPORT_FORMATS.md)

## Tests

240 backend, 140 frontend and 198 browser tests (Chromium, Firefox and WebKit), with an automated accessibility (WCAG AA) check.

```bash
# in backend/
pip install -r requirements-test.txt
ruff check .
pytest -q

# in frontend/
npm run lint
npm test
npm run build

# in the project folder
npm install
npx playwright install
npx playwright test                       # all three browsers
npx playwright test --project=chromium    # Chromium only (144 tests)
```

No test touches a real database. GitHub runs the backend and frontend checks and the build on every push to `main` and every pull request.

## Known limitations

- **Not yet tested in a real classroom.** That is the next step.
- **Recognition needs decent light and faces at least about 48 px tall.** Smaller faces get a stricter limit and a *"Too far - move closer"* label rather than a guess.
- **E-mail needs SMTP settings.** Without them, present/absent notices and password-reset codes are written to the server log instead of sent.
- **The sign-in limit is per network address**, so someone who keeps switching addresses gets more guesses.
- **New accounts start with a simple password** (students: their roll number). It must be changed before anything else works, but whoever signs in first can choose the new one, so ask people to sign in soon.
- **The demo's scores look higher than in a real classroom**, because its five AI-made students are enrolled from the same sample photo.

## Author

**Ayyappa Reddy Nandipati** – [Portfolio](https://ayyappareddy.vercel.app) · [LinkedIn](https://www.linkedin.com/in/ayyappareddynandipati/)

Licensed under the [MIT License](LICENSE).
