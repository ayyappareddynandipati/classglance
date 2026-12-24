import secrets
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from ..api import deps
from ..core.database import get_db
from ..core.security import get_password_hash
from ..models.models import AttendanceSession, FacultySection, Section, TimetableSlot, User
from ..schemas.users import (
    AdminPasswordReset,
    FacultySectionsUpdate,
    PasswordChange,
    UserCreate,
    UserResponse,
)
from ..services.audit import record_audit
from ..services.form_checks import optional_email, required
from ..services.password_rules import check_admin_password, check_lasting_password, is_public_password
from ..services.spreadsheet import cell_str, is_valid_email, read_uploaded_spreadsheet

router = APIRouter()


def _validate_section_ids(db: Session, section_ids: List[int]) -> List[int]:
    unique_ids = list(dict.fromkeys(section_ids))
    if not unique_ids:
        return []
    existing = {row[0] for row in db.query(Section.id).filter(Section.id.in_(unique_ids)).all()}
    missing = [sid for sid in unique_ids if sid not in existing]
    if missing:
        raise HTTPException(status_code=404, detail=f"Section(s) not found: {missing}")
    return unique_ids


def _serialize_user(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        username=user.username,
        role=user.role,
        full_name=user.full_name,
        email=user.email,
        section_ids=[fs.section_id for fs in user.faculty_sections],
    )


@router.post("/", response_model=UserResponse)
def create_user(
    user: UserCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    username = required(user.username, "Username is required")
    required(user.password, "Password is required")
    email = optional_email(user.email) or None
    # Student logins are made together with the student, never here.
    if user.role not in {"faculty", "admin"}:
        raise HTTPException(status_code=400, detail="Role must be faculty or admin")
    if user.role == "admin":
        check_admin_password(user.password)

    # "Rajesh.Kumar" and "rajesh.kumar" count as the same username.
    db_user = db.query(User).filter(func.lower(User.username) == username.lower()).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Username already registered")

    valid_section_ids = _validate_section_ids(db, user.section_ids) if user.role == "faculty" else []

    hashed_password = get_password_hash(user.password)
    full_name = (user.full_name or "").strip() or None
    db_user = User(
        username=username,
        hashed_password=hashed_password,
        role=user.role,
        full_name=full_name,
        email=email,
    )
    db.add(db_user)
    db.flush()
    for section_id in valid_section_ids:
        db.add(FacultySection(user_id=db_user.id, section_id=section_id))
    db.commit()
    db.refresh(db_user)
    return _serialize_user(db_user)


@router.post("/import")
async def import_users(
    file: UploadFile = File(...),
    default_password: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Bulk import faculty/admin accounts from a CSV or Excel (.xlsx/.xls) file."""
    df = await read_uploaded_spreadsheet(file, required_any_of=[("username",)])
    fallback_password = (default_password or "").strip()

    all_sections = db.query(Section).all()
    sections_by_name = {s.name.strip().lower(): s for s in all_sections}
    existing_usernames = {u[0].strip().lower() for u in db.query(User.username).all()}

    created = []
    errors = []

    for idx, row in df.iterrows():
        row_num = int(idx) + 2
        username = cell_str(row, df.columns, "username")
        full_name = cell_str(row, df.columns, "full_name", "name") or None
        raw_role = (cell_str(row, df.columns, "role") or "faculty").lower()
        email = cell_str(row, df.columns, "email") or None
        raw_password = cell_str(row, df.columns, "password")
        raw_sections = cell_str(row, df.columns, "sections", "section", "section_names", "assigned_sections")

        if not username:
            errors.append(f"Row {row_num}: missing username")
            continue
        if email and not is_valid_email(email):
            errors.append(f"Row {row_num} ({username}): invalid email '{email}'")
            continue
        if raw_role not in {"faculty", "admin"}:
            errors.append(f"Row {row_num} ({username}): invalid role '{raw_role}' (use faculty or admin)")
            continue
        if username.lower() in existing_usernames:
            errors.append(f"Row {row_num} ({username}): username already exists")
            continue

        if raw_role == "admin" and is_public_password(raw_password):
            errors.append(f"Row {row_num} ({username}): this password is publicly known, choose another for an admin")
            continue

        assigned_sections: List[Section] = []
        missing_section = None
        if raw_role == "faculty" and raw_sections.lower() in {"all", "all sections"}:
            assigned_sections = list(all_sections)
        elif raw_role == "faculty" and raw_sections:
            tokens = [part.strip() for part in raw_sections.replace(";", ",").split(",") if part.strip()]
            seen_ids = set()
            for token in tokens:
                sec = sections_by_name.get(token.lower())
                if not sec:
                    missing_section = token
                    break
                if sec.id not in seen_ids:
                    seen_ids.add(sec.id)
                    assigned_sections.append(sec)

        if missing_section:
            errors.append(f"Row {row_num} ({username}): section '{missing_section}' not found")
            continue

        # The shared default is for faculty only; an admin login never gets a widely known password.
        shared_password = fallback_password if raw_role == "faculty" else ""
        initial_password = raw_password or shared_password or secrets.token_urlsafe(8)
        db_user = User(
            username=username,
            hashed_password=get_password_hash(initial_password),
            role=raw_role,
            full_name=full_name,
            email=email,
        )
        db.add(db_user)
        db.flush()
        for sec in assigned_sections:
            db.add(FacultySection(user_id=db_user.id, section_id=sec.id))

        existing_usernames.add(username.lower())
        created.append(
            {
                "id": db_user.id,
                "username": db_user.username,
                "full_name": db_user.full_name,
                "role": db_user.role,
                "email": db_user.email,
                "section_ids": [sec.id for sec in assigned_sections],
                "sections": [sec.name for sec in assigned_sections],
                "password": initial_password,
            }
        )

    db.commit()
    record_audit(
        db,
        current_admin.username,
        "bulk_user_import",
        f"{len(created)} users",
        f"skipped={len(errors)}",
    )
    return {
        "message": f"Imported {len(created)} faculty/user account(s), skipped {len(errors)}",
        "created_count": len(created),
        "skipped_count": len(errors),
        "created": created,
        "errors": errors,
    }


@router.get("/", response_model=List[UserResponse])
def read_users(
    skip: int = 0,
    limit: Optional[int] = None,  # None = every row; the dashboards filter and count client-side
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    query = db.query(User).options(selectinload(User.faculty_sections))
    if current_admin.is_demo:
        query = query.filter(User.is_demo == 1)
    users = query.order_by(User.id).offset(skip).limit(limit).all()
    return [_serialize_user(u) for u in users]


@router.put("/{user_id}/sections", response_model=UserResponse)
def update_faculty_sections(
    user_id: int,
    payload: FacultySectionsUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    if target_user.role != "faculty":
        raise HTTPException(status_code=400, detail="Section assignments are only supported for faculty accounts")

    valid_section_ids = _validate_section_ids(db, payload.section_ids)
    db.query(FacultySection).filter(FacultySection.user_id == target_user.id).delete()
    for section_id in valid_section_ids:
        db.add(FacultySection(user_id=target_user.id, section_id=section_id))
    db.commit()
    db.refresh(target_user)
    section_names = (
        [s.name for s in db.query(Section).filter(Section.id.in_(valid_section_ids)).all()]
        if valid_section_ids
        else []
    )
    target_label = f"{target_user.full_name} ({target_user.username})" if target_user.full_name else target_user.username
    record_audit(
        db,
        current_admin.username,
        "faculty_sections_updated",
        target_label,
        f"Sections: {', '.join(section_names) if section_names else 'None'}",
    )
    return _serialize_user(target_user)

@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin)
):
    db_user = db.query(User).filter(User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="User not found")
    if db_user.username == current_admin.username:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    deleted_username = db_user.username
    deleted_role = db_user.role
    target_label = f"{db_user.full_name} ({deleted_username})" if db_user.full_name else deleted_username
    # Past classes and timetable slots stay; Postgres refuses the delete while they still point at the teacher.
    for model in (AttendanceSession, TimetableSlot):
        db.query(model).filter(model.faculty_id == db_user.id).update({"faculty_id": None})
    db.delete(db_user)
    db.commit()
    record_audit(db, current_admin.username, "user_deleted", target_label, f"Role: {deleted_role}")
    return {"message": "User deleted successfully"}


@router.post("/change-password")
def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(deps.get_signed_in_user),
    db: Session = Depends(get_db)
):
    """Change user password. The one route that also works with a first password."""
    from ..core.security import verify_password
    
    # Verify old password
    if not verify_password(password_data.old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Incorrect old password")
    check_lasting_password(db, current_user, password_data.new_password)

    # Update password
    current_user.hashed_password = get_password_hash(password_data.new_password)
    current_user.first_login = 0  # Mark as not first login
    db.commit()
    
    return {"message": "Password changed successfully"}

@router.post("/{user_id}/reset-password")
def reset_user_password(
    user_id: int,
    payload: AdminPasswordReset,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin)
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    required(payload.new_password, "New password is required")
    if target_user.role == "admin":
        check_admin_password(payload.new_password)
    if not payload.force_first_login:
        check_lasting_password(db, target_user, payload.new_password)

    target_user.hashed_password = get_password_hash(payload.new_password)
    target_user.first_login = 1 if payload.force_first_login else 0
    db.commit()
    target_label = f"{target_user.full_name} ({target_user.username})" if target_user.full_name else target_user.username
    record_audit(
        db,
        current_admin.username,
        "password_reset",
        target_label,
        "Temporary password (change required on next login)" if payload.force_first_login else "Password updated",
    )

    return {
        "message": "Password reset successfully",
        "user_id": target_user.id,
        "username": target_user.username,
        "role": target_user.role,
        "first_login": bool(target_user.first_login),
    }
