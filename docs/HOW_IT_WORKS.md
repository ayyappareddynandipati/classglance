# How ClassGlance works

This page explains what happens inside ClassGlance, from enrolling a student to marking a whole class present from one photo. For setup and deployment, see the [README](../README.md).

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

There are three roles:

| Role | Can do |
|---|---|
| **Admin** | Create sections, faculty and students; enrol student faces; reset passwords |
| **Faculty** | Run attendance sessions, see session logs, download CSV/Excel reports |
| **Student** | See their own attendance history |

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

- **Login:** a JWT token valid for 30 minutes, sent by Axios on every request.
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
