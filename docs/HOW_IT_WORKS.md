# How ClassGlance works

This page explains what happens inside ClassGlance, from enrolling a student to marking a whole class present from one photo. For setup, see the [README](../README.md); for hosting, see [DEPLOYMENT.md](DEPLOYMENT.md).

## 1. The big picture

```mermaid
sequenceDiagram
    participant F as Faculty (browser)
    participant API as FastAPI backend
    participant Face as Face service (OpenCV)
    participant DB as Database

    F->>API: POST /attendance/recognize (webcam frame, section, session)
    API->>Face: find faces in the frame (YuNet)
    Face-->>API: boxes + 5 landmarks per face
    API->>Face: align each face and make a 128-number embedding (SFace)
    API->>DB: load enrolled embeddings for this section
    API->>API: compare every face with every student (cosine similarity)
    API->>DB: log each matched student as Present (once per session)
    API-->>F: boxes, names and scores to draw on the video
```

There are three roles.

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
- **Request leave** (any day) or a **correction** (past classes only), with a reason, and follow its status. A leave is never counted as a class; it excuses the student from the classes held that day, and an excused class counts as attended.

The pages work on phones too, so students can check their attendance anywhere.

### Workflow

```
Admin:    import sections → import faculty → import students → enrol faces
          → import timetable
Faculty:  log in → pick today's class → start camera → review Present/Absent
          → complete session (absentees e-mailed) → export report
Student:  log in → check attendance → request leave or a correction
Faculty:  approve or reject requests
```

### The live demo

The landing and sign-in pages have one-click demo buttons. Changes are blocked, and the demo accounts see only the demo class. The demo data can be moved to today's date with a [daily refresh](DEPLOYMENT.md#live-demo-optional).

| Click | You'll see |
|---|---|
| **Admin** | students, sections, faculty, timetable, analytics and the audit log |
| **Faculty** | the live session screen and **Try on sample class photo**, which runs the real face recognition on a sample photo, lists the students it would mark Present and saves nothing; past sessions and leave requests |
| **Student** | overall attendance against the 75% target, a per-subject breakdown, attendance history and leave/correction requests |

## 2. Enrolling a student

1. The admin creates the student. The backend also creates a login whose username and first password are the roll number, and the student must change it on first login.
2. The admin clicks Start and the camera takes 5 photos by itself: straight, one side, the other side, straight. Each picture is first checked by `POST /students/face-check`, which wants one clear face at least 90 px wide and measures the head turn from the eye and nose landmarks. Uploading or capturing 3–5 photos by hand also works.
3. For each photo the backend finds the faces, keeps the **largest** one (the student), and turns it into an **embedding**.
4. Only the embedding (128 numbers) is saved, not the photo. Each one is tagged with the model name (`sface-2021dec`), so embeddings from a different model are never compared with it by mistake.

## 3. Finding faces: YuNet

[YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) is a small neural network (about 230 KB) built into OpenCV as `cv2.FaceDetectorYN`. For every face it returns:

- a box (x, y, width, height) and a confidence score
- 5 landmarks: both eyes, the nose tip and both mouth corners

Settings in `app/services/face_recognition.py`:

| Setting | Default | Why |
|---|---|---|
| `FACE_DETECTION_THRESHOLD` | 0.7 | Ignore weak detections such as patterns that look a bit like faces |
| `FACE_MIN_SIZE` | 24 px | Faces smaller than this are too blurry to use |
| `FACE_MAX_DETECTION_SIDE` | 1600 px | Very large photos are scaled down for detection to save CPU time |

## 4. Recognising faces: SFace

[SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) runs in OpenCV as `cv2.FaceRecognizerSF`.

1. **Align:** `alignCrop` uses the 5 landmarks to rotate and crop the face to 112×112 pixels, so every face is upright and the same size.
2. **Embed:** `feature` turns that crop into 128 numbers. Photos of the same person give vectors that point in nearly the same direction.
3. **Normalise:** each vector is scaled to length 1, so comparing two faces is a single dot product.

SFace scores 99.40% on the LFW face-verification benchmark.

## 5. Matching faces to students

All of a section's embeddings are loaded into one matrix. For each face in the frame:

- **Cosine similarity** with every enrolled embedding is computed in one matrix multiplication (1.0 means identical, around 0 means unrelated).
- A student's score is their **best** score across all their enrolment photos.

Then faces and students are paired **greedily from the highest score down**, and each student can match only one face. If two faces both look like Asha, only the closer match is marked as Asha, and the other stays Unknown.

A pair is accepted only above a threshold:

| Face width | Threshold | Why |
|---|---|---|
| 48 px or more | **0.363** (`FACE_MATCH_THRESHOLD`) | OpenCV's recommended cosine threshold for SFace |
| Under 48 px | **0.5** (`FACE_SMALL_FACE_THRESHOLD`) | Tiny faces carry little detail. In testing, *different* children at ~33 px scored up to 0.66 |

Faces that are too small to match safely are returned with `too_small: true`, and the faculty screen shows *"Too far - move closer"*. It's better to leave a face Unknown and take another photo than to mark the wrong student present.

### When the app is not sure

A face that scores from **0.30** (`FACE_REVIEW_THRESHOLD`) up to its limit is not marked. The response carries a `suggestion` with the closest student and a small picture of the face, and the faculty screen asks *"Is this Ravi?"*.

- **Yes** marks the student Present through the manual attendance route, so it is in the audit log.
- **No** marks nobody, and that student is not suggested again in this session. An automatic match still works.
- A student who already has a record for the session, or whose face is matched elsewhere in the frame, is not suggested. With liveness on, a face is suggested only after it passes.
- The picture is made in memory for the teacher's screen and is never stored.

This needs a person because strangers score in this range too: on the test photos, 5 of 18 clear faces scored 0.30 to 0.363 against someone else when their own record was left out.

## 6. Logging attendance

- A matched student gets one `attendance_logs` row per session (`Present` plus the similarity score). Seeing them again in later frames doesn't add more rows.
- When the faculty clicks **Complete session**, everyone in the section without a log is listed as Absent, and absent students are e-mailed if SMTP is configured.
- Reports for a session can be downloaded as CSV or Excel.

## 7. Database

| Table | What it holds |
|---|---|
| `users` | username, password hash (PBKDF2-SHA256), role, first-login flag |
| `sections` | class name and academic year |
| `students` | name, roll number, e-mail, section |
| `embeddings` | one 128-number face vector per enrolment photo, tagged with the model name |
| `attendance_logs` | student, session id, time, status, similarity score; one row per student and session |
| `auth_attempts` | counts of login and reset-code tries, for the limits below |

Locally the app uses a SQLite file. When `DATABASE_URL` is set (for example a free Neon Postgres database) it uses Postgres instead, so data survives restarts on free hosting.

## 8. Security

The full access table is in [API.md](API.md#access-control).

- **Login:** a JWT token valid for 30 minutes (one day for the demo), sent by Axios on every request.
- **Guessing limits:** 10 wrong passwords per account and network address block sign-in for 15 minutes. A reset code stops working after 5 wrong tries, and an account gets at most 5 codes an hour.
- **Roles:** checked on the server for every route. Attendance sessions, logs and reports are Faculty/Admin only, and a student can only read their own history.
- **Passwords:** only hashes are stored. A forgotten password is reset with a code sent to the account's registered e-mail, never by username alone. An admin can also reset it, and the user must then change it at next login.
- **First admin:** created once from `ADMIN_PASSWORD`. Later deploys never reset it.

## 9. How accurate is it?

`backend/scripts/evaluate_faces.py` checks the pipeline on the group photos in `test/`. It enrols every face from the original photo, then recognises them in a harder copy (80% size, mirrored, brighter, blurred, JPEG quality 60).

**All photos in `test/` are made with an AI image tool. They show no real people.** Results on 24 December 2026:

| Photo | Faces | Typical face width | Found again | Correct | Wrong | Unknown |
|---|---|---|---|---|---|---|
| class-photo.jpg | 5 | 147 px | 5 | 5 | 0 | 0 |
| group-25.jpg | 25 | 32 px | 24 | 23 | 0 | 1 |
| group-6.jpg | 6 | 38 px | 6 | 5 | 0 | 1 |
| **Total** | **36** | | **35** | **33 (91.7%)** | **0** | **2** |

About the photos:

- `class-photo.jpg` shows the five demo students in a classroom.
- `group-25.jpg` is one AI picture. Many of its people look alike to the model (196 of 300 pairs score above 0.363), so the tests use it to count faces and to check one face against its own copy, not to tell people apart.
- `group-6.jpg` is a combined image: six AI-made people placed side by side in one picture. The six were chosen by testing many AI faces and keeping a group that looks different to the model. It checks that the matching keeps working, and does not prove how well the app separates people.

**What this means:**

- No face was given to the wrong person. The three misses were one face not found and two left as Unknown, all in photos with faces under 40 px.
- This is not a real benchmark. The photos are AI-made, few, and partly chosen, and the enrolment and test faces come from the same photo. Real classrooms, with different days, angles and lighting, will score lower. Clear enrolment photos and a camera close enough for faces to be 60 px or wider matter most.

**Compared with the first version of the app.** Both versions were run earlier on one older set of photos. That set showed real people and has been removed, so these numbers cannot be repeated or compared with the table above:

| | Old (DeepFace FaceNet + Haar detector, threshold 0.70) | New (YuNet + SFace) |
|---|---|---|
| Faces detected in the original photos | 50 | **61** |
| Identified correctly in the harder copy | 21 of 50 (42%) | **45 of 61 (74%)** |
| Identified as the wrong person | 0 | **0** |
| Time per group photo (2 CPU cores) | 7–15 s | **0.1–0.4 s** |
| Memory | over 1 GB (TensorFlow) | **about 250 MB** |

On that older set, a simulation with only half the class enrolled marked about 1 wrong student per photo with the plain 0.363 threshold. The stricter rule for small faces brought that to 0.

## 10. Tips for best results

- Enrol 3–5 clear, front-facing photos per student, with slightly different angles and lighting.
- Use a 1080p camera, and place it so back-row faces are at least about 50 px wide. Take extra frames for the back rows.
- Take 2–3 frames per class. Each student is logged only once, so extra frames only fill gaps.
- If you see wrong matches, raise `FACE_MATCH_THRESHOLD` (for example to 0.45). If too many faces stay Unknown, improve the enrolment photos before lowering it.

## 11. Project structure

```
backend/                       # the API: Python, FastAPI, SQLAlchemy and OpenCV face recognition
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
├── api/index.py               # entry point for the live API on Vercel
├── alembic/                   # database migrations
├── scripts/evaluate_faces.py  # accuracy check on the photos in test/
└── tests/                     # pytest suite
frontend/src/                  # React frontend (Vite, Material UI)
├── App.jsx                    # routes (dashboards load on demand), role-protected pages
├── api/                       # axios client with JWT, read-only demo handling
├── context/                   # AuthContext (multi-role and demo sessions), FeedbackContext (messages, questions)
├── pages/                     # Landing, Login, Privacy, AdminDashboard, FacultyDashboard, StudentDashboard
├── features/                  # tabs, dialogs and hooks per role (admin, faculty, student);
│                              # faculty/useLiveSession.js runs a live session
├── components/                # layout (Navbar, PageHeader), common (shared cards, filters, buttons), PrivateRoute
├── hooks/                     # shared hooks: page titles, dialogs, analytics and others
├── assets/fonts/              # Inter and IBM Plex Mono (woff2) with their licences
├── styles/                    # theme, global styles, font setup
└── utils/                     # sessionManager, faceBoxes, saveFile, dateRange, fonts and other helpers
samples/                       # example import files for every upload
tests/e2e/                     # Playwright end-to-end, responsive, security and accessibility tests;
                               # start-backend.mjs runs a throwaway local database
test/                          # group photos for the accuracy check
render.yaml                    # Blueprint for running the backend on Render instead
```

Other frontend commands: `npm run preview` serves the production build that `npm run build` puts in `dist/`.

Backend tests use an in-memory SQLite database. Most stub the face service; `test_face_service.py` runs the real models on a photo from `test/`. The accuracy check is `python scripts/evaluate_faces.py`, run from `backend/`.

## 12. Latest changes (26 December 2026)

- Messages and "Delete ...?" questions are shown in the app's own style and no longer freeze the page.
- The two big dashboard files are split into small tabs, dialogs and hooks.
- The session timer redraws only itself, and names on face boxes no longer cover each other.
- Every row button says whose row it is, cards that can be clicked are real buttons, and a "Skip to content" link comes first on every page.
- An approved leave is no longer counted as a class, so it cannot change anyone else's percentage.
- Teachers get only the students of their own sections, and students cannot open the student list.
- The demo's sample photo lists the students with roll number, Present and score, marked as a preview.
- Filters work as soon as you choose them; **Reset** clears them.
- Every form marks its required fields, shows the error under the field and keeps what was typed.
- Opening a menu or dialog no longer hides the scroll bar or moves the page.
- Browser tests with real admin, teacher and student logins and a test camera.
- Demo accounts see only the demo class, and a demo login ends when its tab is closed.
- A Privacy page, and a preview card when the link is shared.
- The camera takes the 5 enrolment photos by itself and checks each one.
- New accounts must change their first password before they can do anything else.
- Login and reset-code guessing limits.
- One attendance row per student and session, enforced by the database.
- Face data stored as plain numbers instead of pickle.
- The teacher confirms faces the app is not sure about.
- All photos are AI-made and all sample names and roll numbers are made up.
- Fonts are served from the site itself, so the page does not move while loading.
- Landing page in simpler words, bigger demo buttons, day/month/year dates, and an API docs link that follows the backend address.

**Next:** test live sessions in a real classroom with a webcam.
