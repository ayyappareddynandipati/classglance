from typing import Optional

from pydantic import BaseModel


class TimetableCreate(BaseModel):
    section_id: int
    faculty_id: Optional[int] = None
    subject: str
    day_of_week: str
    start_time: str
    end_time: str
