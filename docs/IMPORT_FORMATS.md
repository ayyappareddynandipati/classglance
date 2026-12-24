# Excel and CSV import formats

Each import reads the first sheet of a `.xlsx` file, or a `.csv`. Headers are not case-sensitive. Valid rows are saved, and each skipped row is reported with its row number and the reason. The admin page has a template to download for each spreadsheet import.

| Import | Columns |
|---|---|
| Sections | `year`, `branch`, `section` → saved as "`year` - `branch` - `section`" |
| Faculty | `username`, `full_name`, `password`, `email`, `sections` (comma-separated section names, `all` for every section, blank for none) |
| Students | `name`, `roll_number`, `section` (an existing section name), plus `email` (optional, must be a valid address). Students sign in with their roll number as both username and first password |
| Timetable | `section`, `faculty` (username), `subject`, `day_of_week` (Monday…Sunday), `start_time`, `end_time` (24-hour `HH:MM`, end after start; no overlap with the same section's or the same teacher's classes) |
| Faces (ZIP) | one photo per student, named `<roll_number>.jpg` (or `.png`, `.webp`) |

## Sample files

`samples/` has working examples of each upload. Use one set per database. Import in this order: **Sections → Faculty → Students → Faces → Timetable**.

1. **Quick start** (`samples/*.csv` / `*.xlsx` + `faces.zip`) – 2 sections, 3 faculty, 6 students, 4 timetable slots; `faces.zip` enrols 5 of the students so you can try recognition straight away.
2. **Full class** (`samples/full-class/`) – 3 sections, 5 faculty, 106 students and a full week's timetable (46 slots).
3. **Error tests** (`samples/invalid/`) – files with deliberate mistakes (missing fields, bad e-mails, unknown sections, `2pm` times, clashing slots) to see how the app reports them.

All names and e-mails are made up (`example.com`, `example.edu`). [samples/README.md](../samples/README.md) lists what each file creates.
