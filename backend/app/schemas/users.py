from typing import List, Optional

from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    username: str
    password: str
    role: str
    full_name: Optional[str] = None
    email: Optional[str] = None
    section_ids: List[int] = Field(default_factory=list)


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    full_name: Optional[str] = None
    email: Optional[str] = None
    section_ids: List[int] = Field(default_factory=list)


class FacultySectionsUpdate(BaseModel):
    section_ids: List[int] = Field(default_factory=list)


class PasswordChange(BaseModel):
    old_password: str
    new_password: str


class AdminPasswordReset(BaseModel):
    new_password: str
    force_first_login: bool = True
