# ClassGlance Sample Data

Ready-to-upload files for testing bulk setup in the **Admin Dashboard**. Every file comes as
**CSV** and **Excel** (`.xlsx`), with the exact column headers of the app's import templates.
All people, emails and roll numbers are fictional and use `example.com` / `example.edu`.
Nothing clashes with the live demo (`demo_admin`, `demo_faculty`, `DEMO001`, "Demo - …").

There are two sets. **Use one set per database.** They share the two CSE section names and
some time slots, so importing both makes the second set report "already exists" and timetable
clashes.

| Set | Folder | Size | Best for |
|---|---|---|---|
| **Quick start** | `samples/` | 2 sections, 3 faculty, 6 students, 4 timetable slots, `faces.zip` | A 2-minute walkthrough, including face enrolment and recognition |
| **Full class** | `samples/full-class/` | 3 sections, 5 faculty, 6 subjects, 106 students, 46 timetable slots | Realistic volume: lists over 100 students, searching, a full week's timetable |

## Import order (both sets)

Sign in as an admin. Each tab has an **Import CSV / Excel** button. Import in this order,
because later files refer to names from earlier ones:

| # | File | Admin tab → button | Quick start result | Full class result |
|---|---|---|---|---|
| 1 | `sections` | Sections → Import CSV / Excel | 3rd Year - CSE - A, 3rd Year - CSE - B | + 2nd Year - ECE - A (3 total) |
| 2 | `faculty` | Faculty → Import CSV / Excel | `prof_sharma`, `prof_mehta`, `prof_hod` (password `Faculty@123`) | `prof_iyer`, `prof_reddy`, `prof_khan`, `prof_nair`, `prof_bose` (password `Welcome@2026`), 9 section assignments |
| 3 | `students` | Students → Import CSV / Excel | 6 students, `CS24001`–`CS24006` | 106 students: `21CSE001`–`21CSE072` (CSE A/B), `22ECE001`–`22ECE034` (ECE A) |
| 4 | `faces.zip` (quick start only) | Students → Bulk Face ZIP | Enrols faces for `CS24001`–`CS24005`; `CS24006` stays **Pending** | n/a (no photos; enrol faces through the app) |
| 5 | `timetable` | Timetable → Import CSV / Excel | 4 weekly slots | 46 slots (Mon–Fri, 3 periods a day per section, plus 1 Saturday class), no teacher double-booked |

**Logins created:** faculty use the password in the file and must change it at first login.
Students sign in with their roll number as both username and first password, and must change it.
Don't import these into a production database unless you mean to keep the sample accounts.

**Subjects and attendance:** there is no subjects import, because subjects are the `subject`
text in timetable rows. There is no attendance import either. Attendance comes from
recognition sessions or manual marking.

**Phone numbers:** the app doesn't store them, so no file has a phone column.

## Columns the importer expects

| File | Columns |
|---|---|
| sections | `year`, `branch`, `section` → name becomes "`year` - `branch` - `section`" |
| faculty | `username`, `full_name`, `password`, `email`, `sections` (comma-separated section names) |
| students | `name`, `roll_number`, `email` (optional, must be a valid address), `section` (existing section name) |
| timetable | `section`, `faculty` (username), `subject`, `day_of_week` (Monday…Sunday), `start_time`, `end_time` (24-hour `HH:MM`, end after start, no overlap for the same section or teacher) |

## Error-testing files (`samples/invalid/`)

Import these **after the full-class set** to see how the app reports problems. Each import skips
the bad rows with a row-by-row message and **still saves the valid rows**.

| File | Deliberate mistakes | Valid rows saved |
|---|---|---|
| `sections_errors.csv` | missing year · missing branch/section · section already exists | 1 (`1st Year - CIVIL - A`) |
| `faculty_errors.csv` | missing username · duplicate username · invalid email · unknown section | 0 |
| `students_errors.csv` | missing name · missing roll number · invalid email · roll already exists · unknown section · same roll twice in the file | 1 (`21CSE904`) |
| `timetable_errors.csv` | unknown section · unknown faculty · invalid day · missing subject · missing end time · "2pm"/"1pm" time · clash with an existing slot | 0 |

## Face data

Only `faces.zip` in the quick-start set contains photos: five portraits made with an AI image tool,
no real people. To try recognition after importing it, use `test/class-photo.jpg`. For other students, enrol faces in the
app: **Students → camera icon** (3–5 photos), or **Bulk Face ZIP** with files named
`<roll_number>.jpg`. Only the 128-number face embeddings are stored, never the photos.
