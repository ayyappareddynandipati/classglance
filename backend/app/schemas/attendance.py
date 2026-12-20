from typing import Optional

from pydantic import BaseModel


class ManualAttendanceRequest(BaseModel):
    session_id: str
    section_id: int
    student_id: int
    status: str
    subject: Optional[str] = None


class LowAttendanceAlertRequest(BaseModel):
    section_id: int
    threshold: float = 75.0


class StudentAttendanceRequestCreate(BaseModel):
    session_id: str
    subject: Optional[str] = None
    request_type: str  # correction | leave
    reason: str


class AttendanceRequestReview(BaseModel):
    status: str  # Approved | Rejected
