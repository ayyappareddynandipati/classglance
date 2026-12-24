import io
import zipfile
from pathlib import Path
from typing import List, Optional

import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from ..api import deps
from ..core.database import get_db
from ..core.security import get_password_hash
from ..models.models import Embedding, Section, Student, User
from ..services.audit import record_audit
from ..services.embeddings import encode_embedding, is_current_embedding
from ..services.face_recognition import face_service  # Singleton instance
from ..services.form_checks import optional_email, required
from ..services.spreadsheet import build_excel_template, cell_str, is_valid_email, read_uploaded_spreadsheet

router = APIRouter()

# Automatic enrolment keeps a camera picture only when the face is this wide (pixels) and this certain.
AUTO_MIN_FACE_WIDTH = 90
AUTO_MIN_SCORE = 0.8


def _create_student_and_user(
    db: Session,
    name: str,
    roll_number: str,
    email: str,
    section_id: int,
) -> Student:
    student = Student(name=name, roll_number=roll_number, email=email, section_id=section_id)
    db.add(student)
    user = User(
        username=roll_number,
        hashed_password=get_password_hash(roll_number),
        role="student",
        full_name=name,
        email=email or None,
        first_login=1,
    )
    db.add(user)
    return student


def _refuse_used_roll_number(db: Session, roll_number: str, student: Optional[Student] = None) -> None:
    """The roll number is also the username. "cs1" and "CS1" count as the same. `student` is the one being edited."""
    same_roll = db.query(Student).filter(func.lower(Student.roll_number) == roll_number.lower())
    same_login = db.query(User).filter(func.lower(User.username) == roll_number.lower())
    if student:
        same_roll = same_roll.filter(Student.id != student.id)
        same_login = same_login.filter(User.username != student.roll_number)
    if same_roll.first():
        raise HTTPException(status_code=400, detail="Student with this roll number already exists")
    if same_login.first():
        raise HTTPException(status_code=400, detail="User account with this roll number already exists")


@router.post("/", response_model=dict)
def create_student(
    name: str = Form(...),
    roll_number: str = Form(...),
    email: str = Form(""),
    section_id: int = Form(...),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    roll_number = required(roll_number, "Roll number is required")
    name = required(name, "Student name is required")
    email = optional_email(email)

    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found. Please create the section first.")
    _refuse_used_roll_number(db, roll_number)

    student = _create_student_and_user(db, name, roll_number, email, section_id)
    db.commit()

    return {
        "id": student.id,
        "name": student.name,
        "username": roll_number,
        "initial_password": roll_number,
        "message": "Student account created. Share these credentials with the student.",
    }


@router.get("/import-template")
def download_import_template(
    target: str = "students",
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Download a sample .xlsx template with exact column headers for bulk import."""
    filename, payload = build_excel_template(target)
    return Response(
        content=payload,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/import")
async def import_students(
    file: UploadFile = File(...),
    section_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Bulk import students from a CSV or Excel (.xlsx/.xls) file."""
    df = await read_uploaded_spreadsheet(file, required_any_of=[("name",), ("roll_number", "roll")])

    sections_by_id = {s.id: s for s in db.query(Section).all()}
    sections_by_name = {s.name.strip().lower(): s for s in sections_by_id.values()}
    taken = {r[0].lower() for r in db.query(Student.roll_number).all()}
    taken |= {u[0].lower() for u in db.query(User.username).all()}

    created = []
    errors = []

    for idx, row in df.iterrows():
        row_num = int(idx) + 2  # 1-indexed header + 1
        name = cell_str(row, df.columns, "name")
        roll_number = cell_str(row, df.columns, "roll_number", "roll")
        email = cell_str(row, df.columns, "email")

        if not name or not roll_number:
            errors.append(f"Row {row_num}: missing name or roll_number")
            continue
        if email and not is_valid_email(email):
            errors.append(f"Row {row_num} ({roll_number}): invalid email '{email}'")
            continue

        target_section_id = section_id
        raw_section_id = cell_str(row, df.columns, "section_id")
        raw_section_name = cell_str(row, df.columns, "section", "section_name")
        if raw_section_id:
            try:
                target_section_id = int(raw_section_id)
            except (TypeError, ValueError):
                errors.append(f"Row {row_num} ({roll_number}): invalid section_id")
                continue
        elif raw_section_name:
            sec = sections_by_name.get(raw_section_name.lower())
            if not sec:
                errors.append(f"Row {row_num} ({roll_number}): section '{raw_section_name}' not found")
                continue
            target_section_id = sec.id

        if not target_section_id or target_section_id not in sections_by_id:
            errors.append(f"Row {row_num} ({roll_number}): valid section is required")
            continue

        if roll_number.lower() in taken:
            errors.append(f"Row {row_num} ({roll_number}): already exists")
            continue

        _create_student_and_user(db, name, roll_number, email, target_section_id)
        taken.add(roll_number.lower())
        created.append({"name": name, "roll_number": roll_number, "section_id": target_section_id})

    db.commit()
    record_audit(
        db,
        current_admin.username,
        "bulk_student_import",
        f"{len(created)} students",
        f"skipped={len(errors)}",
    )
    return {
        "message": f"Imported {len(created)} student(s), skipped {len(errors)}",
        "created_count": len(created),
        "skipped_count": len(errors),
        "created": created,
        "errors": errors,
    }


@router.post("/enroll-zip")
async def enroll_faces_zip(
    file: UploadFile = File(...),
    replace: bool = Form(False),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Bulk-enrol student faces from a ZIP archive of <roll_number>.jpg or <roll_number>/img.jpg."""
    contents = await file.read()
    try:
        zf = zipfile.ZipFile(io.BytesIO(contents))
    except zipfile.BadZipFile:
        raise HTTPException(status_code=400, detail="Invalid ZIP archive") from None

    students_by_roll = {s.roll_number.strip().lower(): s for s in db.query(Student).all()}
    replaced_student_ids = set()
    enrolled_student_ids = set()
    total_images = 0
    results = []
    errors = []

    image_exts = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
    with zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            entry_path = Path(info.filename)
            if entry_path.name.startswith(".") or "__MACOSX" in entry_path.parts:
                continue
            if entry_path.suffix.lower() not in image_exts:
                continue

            total_images += 1
            # Match either <roll>.jpg or <roll>/photo.jpg
            candidates = [entry_path.stem.strip().lower()]
            if len(entry_path.parts) >= 2:
                candidates.append(entry_path.parts[-2].strip().lower())
            student = next((students_by_roll[c] for c in candidates if c in students_by_roll), None)
            if not student:
                errors.append(f"{info.filename}: no matching student roll number")
                continue

            img_bytes = zf.read(info.filename)
            img = cv2.imdecode(np.frombuffer(img_bytes, np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                errors.append(f"{info.filename}: could not decode image")
                continue

            faces = face_service.preprocess_image(img)
            if not faces:
                errors.append(f"{info.filename}: no face detected")
                continue

            faces.sort(key=lambda x: x["box"][2] * x["box"][3], reverse=True)
            embedding_vector = face_service.generate_embedding(faces[0]["face_img"])
            if embedding_vector is None:
                errors.append(f"{info.filename}: failed to extract face embedding")
                continue

            if replace and student.id not in replaced_student_ids:
                db.query(Embedding).filter(Embedding.student_id == student.id).delete()
                replaced_student_ids.add(student.id)

            db.add(Embedding(student_id=student.id, embedding_vector=encode_embedding(embedding_vector)))
            enrolled_student_ids.add(student.id)
            results.append({"filename": info.filename, "roll_number": student.roll_number, "status": "enrolled"})

    db.commit()
    record_audit(
        db,
        current_admin.username,
        "bulk_zip_enroll",
        f"{len(enrolled_student_ids)} students",
        f"images={len(results)}/{total_images}",
    )
    return {
        "message": f"Enrolled {len(results)} image(s) across {len(enrolled_student_ids)} student(s)",
        "enrolled_students": len(enrolled_student_ids),
        "enrolled_images": len(results),
        "total_images": total_images,
        "results": results,
        "errors": errors,
    }


@router.post("/face-check")
def check_face(file: UploadFile = File(...), current_admin: User = Depends(deps.get_current_active_admin)):
    """Is this camera picture good enough to enrol? The picture is not stored."""
    contents = file.file.read()
    img = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR) if contents else None
    faces = face_service.preprocess_image(img) if img is not None else []
    if not faces:
        return {"status": "no_face", "turn": 0.0}

    faces = sorted(faces, key=lambda f: f["box"][2], reverse=True)
    width = faces[0]["box"][2]
    if width < AUTO_MIN_FACE_WIDTH:
        status = "too_far"
    # A much smaller face is somebody far behind the student, not a second person at the camera.
    elif len(faces) > 1 and faces[1]["box"][2] >= width / 2:
        status = "many_faces"
    elif faces[0]["score"] < AUTO_MIN_SCORE:
        status = "not_clear"
    else:
        status = "ok"
    return {"status": status, "turn": round(faces[0]["turn"], 3)}


@router.post("/{student_id}/enroll")
async def enroll_face(
    student_id: int,
    files: List[UploadFile] = File(...),
    replace: bool = Form(False),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Drop vectors made by an older face model (or all vectors when replacing).
    for embed in list(student.embeddings):
        if replace or not is_current_embedding(embed.embedding_vector):
            db.delete(embed)

    count = 0
    results = []
    for file in files:
        contents = await file.read()
        nparr = np.frombuffer(contents, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            results.append({"filename": file.filename, "status": "invalid_image", "face_width": 0})
            continue

        faces = face_service.preprocess_image(img)
        if not faces:
            results.append({"filename": file.filename, "status": "no_face", "face_width": 0})
            continue

        # The largest face in an enrolment photo is taken to be the student.
        faces.sort(key=lambda x: x["box"][2] * x["box"][3], reverse=True)
        face_width = int(faces[0]["box"][2])
        embedding_vector = face_service.generate_embedding(faces[0]["face_img"])
        if embedding_vector is None:
            results.append({"filename": file.filename, "status": "embedding_failed", "face_width": face_width})
            continue

        db.add(Embedding(student_id=student.id, embedding_vector=encode_embedding(embedding_vector)))
        count += 1
        results.append({"filename": file.filename, "status": "enrolled", "face_width": face_width})

    db.commit()
    return {
        "message": f"Successfully enrolled {count} face images",
        "enrolled_count": count,
        "total_files": len(files),
        "results": results,
    }


@router.delete("/{student_id}/embeddings")
def clear_student_embeddings(
    student_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    deleted = db.query(Embedding).filter(Embedding.student_id == student.id).delete()
    db.commit()
    record_audit(
        db,
        current_admin.username,
        "embeddings_cleared",
        f"{student.name} ({student.roll_number})",
        f"Cleared {deleted} face embedding(s)",
    )
    return {"message": f"Cleared {deleted} enrolled face embedding(s)", "deleted_count": deleted}


@router.delete("/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    roll_number = student.roll_number
    student_label = f"{student.name} ({roll_number})"
    section_name = student.section.name if student.section else "Unassigned"
    user = db.query(User).filter(User.username == student.roll_number).first()
    if user:
        db.delete(user)

    db.delete(student)
    db.commit()
    record_audit(db, current_admin.username, "student_deleted", student_label, f"Section: {section_name}")

    return {"message": "Student and associated user account deleted successfully"}


@router.get("/", response_model=List[dict])
def list_students(
    skip: int = 0,
    limit: Optional[int] = None,  # None = every row; the dashboards filter and count client-side
    db: Session = Depends(get_db),
    current_staff: User = Depends(deps.get_current_staff),
):
    """Teachers get the students of their own sections, admins get everyone, students get nothing."""
    query = db.query(Student).options(selectinload(Student.embeddings))
    allowed = deps.get_faculty_assigned_section_ids(db, current_staff)
    if allowed is not None:
        query = query.filter(Student.section_id.in_(allowed))
    students = query.order_by(Student.id).offset(skip).limit(limit).all()
    roll_numbers = [s.roll_number for s in students]
    user_map = (
        dict(db.query(User.username, User.id).filter(User.username.in_(roll_numbers), User.role == "student").all())
        if roll_numbers
        else {}
    )
    return [
        {
            "id": s.id,
            "user_id": user_map.get(s.roll_number),
            "name": s.name,
            "roll_number": s.roll_number,
            "email": s.email,
            "section_id": s.section_id,
            # Only embeddings from the current face model count as enrolled
            "embeddings": [{"id": e.id} for e in s.embeddings if is_current_embedding(e.embedding_vector)],
        }
        for s in students
    ]


@router.put("/{student_id}")
def update_student(
    student_id: int,
    name: str = Form(None),
    roll_number: str = Form(None),
    email: str = Form(None),
    section_id: int = Form(None),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Check everything first, so a refused form changes nothing.
    if name is not None:
        name = required(name, "Student name is required")
    if roll_number is not None:
        roll_number = required(roll_number, "Roll number is required")
        _refuse_used_roll_number(db, roll_number, student)
    if email is not None:
        email = optional_email(email)
    if section_id is not None and not db.query(Section).filter(Section.id == section_id).first():
        raise HTTPException(status_code=404, detail="Section not found")

    user = db.query(User).filter(User.username == student.roll_number).first()
    if name is not None:
        student.name = name
        if user:
            user.full_name = name
    if roll_number is not None:
        student.roll_number = roll_number
        if user:
            user.username = roll_number
    if email is not None:
        student.email = email
        if user:
            user.email = email or None
    if section_id is not None:
        student.section_id = section_id

    db.commit()

    return {
        "message": "Student updated successfully",
        "student": {
            "id": student.id,
            "name": student.name,
            "roll_number": student.roll_number,
            "email": student.email,
            "section_id": student.section_id,
        },
    }
