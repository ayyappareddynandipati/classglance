from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..api import deps
from ..core.database import get_db
from ..models.models import AttendanceSession, Section, User
from ..schemas.sections import SectionCreate, SectionResponse, SectionUpdate
from ..services.audit import record_audit
from ..services.form_checks import required
from ..services.spreadsheet import cell_str, read_uploaded_spreadsheet

router = APIRouter()


def _resolve_section_fields(
    name: Optional[str],
    academic_year: str,
    branch: Optional[str],
    section_code: Optional[str],
) -> tuple[str, str, Optional[str], Optional[str]]:
    clean_year = required(academic_year, "Year is required")
    clean_branch = (branch or "").strip() or None
    clean_code = (section_code or "").strip() or None
    explicit_name = (name or "").strip()

    if clean_branch and clean_code:
        resolved_name = explicit_name or f"{clean_year} - {clean_branch} - {clean_code}"
    else:
        resolved_name = explicit_name

    if not resolved_name:
        raise HTTPException(
            status_code=400,
            detail="Provide section name, or year + branch + section code",
        )
    return resolved_name, clean_year, clean_branch, clean_code


def _refuse_used_name(db: Session, name: str, section_id: Optional[int] = None) -> None:
    """"cse - a" and "CSE - A" count as the same name. `section_id` is the section being edited."""
    same_name = db.query(Section.id).filter(func.lower(Section.name) == name.lower(), Section.id != (section_id or 0))
    if same_name.first():
        raise HTTPException(status_code=400, detail="Section with this name already exists")


def _serialize_section(section: Section) -> SectionResponse:
    return SectionResponse(
        id=section.id,
        name=section.name,
        academic_year=section.academic_year,
        branch=section.branch,
        section_code=section.section_code,
    )


@router.post("/", response_model=SectionResponse)
def create_section(
    section: SectionCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Create a new section (Admin only)"""
    resolved_name, year, branch, section_code = _resolve_section_fields(
        section.name,
        section.academic_year,
        section.branch,
        section.section_code,
    )
    _refuse_used_name(db, resolved_name)

    db_section = Section(
        name=resolved_name,
        academic_year=year,
        branch=branch,
        section_code=section_code,
    )
    db.add(db_section)
    db.commit()
    db.refresh(db_section)
    return _serialize_section(db_section)


@router.post("/import")
async def import_sections(
    file: UploadFile = File(...),
    academic_year: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Bulk import sections from CSV or Excel (supports Year + Branch + Section or Name + Academic Year)."""
    df = await read_uploaded_spreadsheet(
        file,
        required_any_of=[("name", "section", "section_name", "section_code", "branch")],
    )
    default_year = (academic_year or "").strip()

    existing_names = {s.name.strip().lower() for s in db.query(Section).all()}
    created = []
    errors = []

    for idx, row in df.iterrows():
        row_num = int(idx) + 2
        year = cell_str(row, df.columns, "year", "academic_year") or default_year
        branch = cell_str(row, df.columns, "branch", "department", "dept")
        section_code = cell_str(row, df.columns, "section_code", "section", "section_name")
        explicit_name = cell_str(row, df.columns, "name")

        if branch and section_code and year:
            name = explicit_name or f"{year} - {branch} - {section_code}"
        else:
            name = explicit_name or section_code

        if not name:
            errors.append(f"Row {row_num}: missing section name or branch/section")
            continue
        if not year:
            errors.append(f"Row {row_num} ({name}): academic_year/year is required")
            continue
        if name.lower() in existing_names:
            errors.append(f"Row {row_num} ({name}): already exists")
            continue

        section = Section(
            name=name,
            academic_year=year,
            branch=branch or None,
            section_code=section_code or None,
        )
        db.add(section)
        db.flush()
        existing_names.add(name.lower())
        created.append(
            {
                "id": section.id,
                "name": section.name,
                "academic_year": section.academic_year,
                "branch": section.branch,
                "section_code": section.section_code,
            }
        )

    db.commit()
    record_audit(
        db,
        current_admin.username,
        "bulk_section_import",
        f"{len(created)} sections",
        f"skipped={len(errors)}",
    )
    return {
        "message": f"Imported {len(created)} section(s), skipped {len(errors)}",
        "created_count": len(created),
        "skipped_count": len(errors),
        "created": created,
        "errors": errors,
    }


@router.get("/", response_model=List[SectionResponse])
def list_sections(
    skip: int = 0,
    limit: Optional[int] = None,  # None = every row; the dashboards filter and count client-side
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
):
    """List sections: faculty see their assigned ones, students their own, admins all."""
    query = db.query(Section)
    assigned = deps.get_faculty_assigned_section_ids(db, current_user)
    if assigned is not None:
        query = query.filter(Section.id.in_(assigned))
    sections = query.order_by(Section.id).offset(skip).limit(limit).all()
    return [_serialize_section(s) for s in sections]


@router.get("/{section_id}", response_model=SectionResponse)
def get_section(
    section_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(deps.get_current_user),
):
    """Get section by ID"""
    deps.ensure_section_access(db, current_user, section_id)
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")
    return _serialize_section(section)


@router.put("/{section_id}", response_model=SectionResponse)
def update_section(
    section_id: int,
    section_update: SectionUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Update section (Admin only)"""
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    resolved_name, year, branch, section_code = _resolve_section_fields(
        section_update.name,
        section_update.academic_year,
        section_update.branch,
        section_update.section_code,
    )

    _refuse_used_name(db, resolved_name, section.id)

    section.name = resolved_name
    section.academic_year = year
    section.branch = branch
    section.section_code = section_code
    db.commit()
    db.refresh(section)
    return _serialize_section(section)


@router.delete("/{section_id}")
def delete_section(
    section_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(deps.get_current_active_admin),
):
    """Delete section (Admin only)"""
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    if section.students:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete section with {len(section.students)} students. Reassign students first.",
        )

    # Past classes stay in the reports; Postgres refuses the delete while they still point at the section.
    db.query(AttendanceSession).filter(AttendanceSession.section_id == section.id).update({"section_id": None})
    db.delete(section)
    db.commit()
    return {"message": "Section deleted successfully"}
