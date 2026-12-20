from typing import Optional

from pydantic import BaseModel


class SectionCreate(BaseModel):
    name: Optional[str] = None
    academic_year: str
    branch: Optional[str] = None
    section_code: Optional[str] = None


class SectionUpdate(BaseModel):
    name: Optional[str] = None
    academic_year: str
    branch: Optional[str] = None
    section_code: Optional[str] = None


class SectionResponse(BaseModel):
    id: int
    name: str
    academic_year: str
    branch: Optional[str] = None
    section_code: Optional[str] = None
