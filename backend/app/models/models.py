from datetime import datetime, timedelta, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, LargeBinary, String, UniqueConstraint
from sqlalchemy.orm import relationship

from ..core.database import Base

IST = timezone(timedelta(hours=5, minutes=30))

def now_ist():
    # Stored as naive IST wall-clock time so SQLite and Postgres save the same value
    # (Postgres would otherwise convert an aware time to UTC in a plain timestamp column).
    return datetime.now(IST).replace(tzinfo=None)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    role = Column(String)  # admin, faculty, student
    full_name = Column(String, nullable=True)
    email = Column(String, nullable=True)
    first_login = Column(Integer, default=1)  # SQLite uses 1/0 for boolean
    is_demo = Column(Integer, default=0, nullable=False, server_default="0")  # read-only demo account
    created_at = Column(DateTime, default=now_ist)

    faculty_sections = relationship("FacultySection", back_populates="user", cascade="all, delete-orphan")
    otp_requests = relationship("PasswordResetOTP", back_populates="user", cascade="all, delete-orphan")

class Section(Base):
    __tablename__ = "sections"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)
    academic_year = Column(String)
    branch = Column(String, nullable=True)
    section_code = Column(String, nullable=True)
    
    students = relationship("Student", back_populates="section")
    faculty_assignments = relationship("FacultySection", back_populates="section", cascade="all, delete-orphan")
    timetable_slots = relationship("TimetableSlot", back_populates="section", cascade="all, delete-orphan")

class FacultySection(Base):
    __tablename__ = "faculty_sections"
    __table_args__ = (UniqueConstraint("user_id", "section_id", name="uq_faculty_section"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=False, index=True)

    user = relationship("User", back_populates="faculty_sections")
    section = relationship("Section", back_populates="faculty_assignments")

class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    roll_number = Column(String, unique=True, index=True)
    email = Column(String, nullable=True)
    section_id = Column(Integer, ForeignKey("sections.id"))
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True) # Optional link to user account
    enrollment_date = Column(DateTime, default=now_ist)

    section = relationship("Section", back_populates="students")
    embeddings = relationship("Embedding", back_populates="student", cascade="all, delete-orphan")
    attendance_logs = relationship("AttendanceLog", back_populates="student", cascade="all, delete-orphan")
    attendance_requests = relationship("AttendanceRequest", back_populates="student", cascade="all, delete-orphan")

class Embedding(Base):
    __tablename__ = "embeddings"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    embedding_vector = Column(LargeBinary) # see services/embeddings.py for the format
    created_at = Column(DateTime, default=now_ist)

    student = relationship("Student", back_populates="embeddings")

class AttendanceLog(Base):
    __tablename__ = "attendance_logs"
    __table_args__ = (UniqueConstraint("student_id", "session_id", name="uq_attendance_student_session"),)

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    session_id = Column(String, index=True) # ID to group a class session
    timestamp = Column(DateTime, default=now_ist)
    status = Column(String) # Present, Late, Absent
    confidence_score = Column(Float)

    student = relationship("Student", back_populates="attendance_logs")


class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, unique=True, index=True, nullable=False)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=True, index=True)
    subject = Column(String, nullable=True)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=now_ist)


class PasswordResetOTP(Base):
    __tablename__ = "password_reset_otps"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    otp_hash = Column(String, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Integer, default=0)
    created_at = Column(DateTime, default=now_ist)

    user = relationship("User", back_populates="otp_requests")


class AuthAttempt(Base):
    """How many times something guessable was tried (see services/attempt_limit.py)."""

    __tablename__ = "auth_attempts"

    key = Column(String, primary_key=True)
    count = Column(Integer, nullable=False)
    expires_at = Column(DateTime, nullable=False, index=True)


class TimetableSlot(Base):
    __tablename__ = "timetable_slots"

    id = Column(Integer, primary_key=True, index=True)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=False, index=True)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    subject = Column(String, nullable=False)
    day_of_week = Column(String, nullable=False)  # Monday..Sunday
    start_time = Column(String, nullable=False)  # HH:MM
    end_time = Column(String, nullable=False)  # HH:MM
    created_at = Column(DateTime, default=now_ist)

    section = relationship("Section", back_populates="timetable_slots")


class AttendanceRequest(Base):
    __tablename__ = "attendance_requests"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    session_id = Column(String, nullable=False, index=True)
    subject = Column(String, nullable=True)
    request_type = Column(String, nullable=False)  # correction | leave
    reason = Column(String, nullable=False)
    status = Column(String, default="Pending", index=True)  # Pending | Approved | Rejected
    reviewed_by = Column(String, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=now_ist)

    student = relationship("Student", back_populates="attendance_requests")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_username = Column(String, nullable=False, index=True)
    action = Column(String, nullable=False, index=True)
    target = Column(String, nullable=False)
    details = Column(String, nullable=True)
    created_at = Column(DateTime, default=now_ist)
