# ClassGlance Sample Data

Ready-to-upload sample files for testing bulk setup in **Admin Dashboard**.

## Files

| File | Where to Upload | Purpose |
| --- | --- | --- |
| `sections.csv` / `sections.xlsx` | **Admin → Sections → Import CSV / Excel** | Creates `3rd Year - CSE - A` and `3rd Year - CSE - B` from `year`, `branch`, `section` |
| `faculty.csv` / `faculty.xlsx` | **Admin → Faculty → Import CSV / Excel** | Creates `prof_sharma`, `prof_mehta`, and `prof_hod` with section assignments |
| `students.csv` / `students.xlsx` | **Admin → Students → Import CSV / Excel** | Imports 6 students (`CS24001`–`CS24006`) across `3rd Year - CSE - A` & `3rd Year - CSE - B` |
| `faces.zip` | **Admin → Students → Bulk Face ZIP** | Enrols 5 student faces (`CS24001`–`CS24005`); `CS24006` stays `Pending` |
| `timetable.csv` / `timetable.xlsx` | **Admin → Timetable → Import CSV / Excel** | Schedules 4 weekly class slots linked to each faculty & section |

## Recommended Import Order

1. **Sections** (`sections.csv` or `sections.xlsx`) — creates `3rd Year - CSE - A` and `3rd Year - CSE - B`.
2. **Faculty** (`faculty.csv` or `faculty.xlsx`) — creates faculty logins (`Faculty@123`) and assigns them to sections.
3. **Students** (`students.csv` or `students.xlsx`) — creates 6 students (default student login password equals each `roll_number`).
4. **Faces** (`faces.zip`) — enrols faces for `CS24001`–`CS24005` (leaving `CS24006` as `Pending`).
5. **Timetable** (`timetable.csv` or `timetable.xlsx`) — populates weekly slots so each faculty sees only their subjects for the selected section.
