"""Which passwords are refused because other people already know them."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.security import verify_password
from app.models.models import Student, User

MIN_LENGTH = 6
# Printed in the README, the sample files or the app itself, so anyone can read them.
PUBLIC_PASSWORDS = {"faculty@123", "admin123", "welcome@2026"}


def is_public_password(password: str) -> bool:
    return password.strip().lower() in PUBLIC_PASSWORDS


def check_admin_password(password: str) -> None:
    """An admin account never gets a publicly known password, not even as a first password."""
    if is_public_password(password):
        raise HTTPException(status_code=400, detail="This password is publicly known. Choose another one for an admin.")


def check_lasting_password(db: Session, user: User, new_password: str) -> None:
    """Rules for a password the user will keep, as opposed to a first password they must change."""
    if len(new_password) < MIN_LENGTH:
        raise HTTPException(status_code=400, detail=f"New password must be at least {MIN_LENGTH} characters")
    if is_public_password(new_password):
        raise HTTPException(status_code=400, detail="This password is publicly known. Choose another one.")
    own_names = {user.username} | {row[0] for row in db.query(Student.roll_number).filter(Student.user_id == user.id)}
    if new_password.strip().lower() in {name.strip().lower() for name in own_names if name}:
        raise HTTPException(status_code=400, detail="The password cannot be your username or roll number.")
    if verify_password(new_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="The new password must be different from the old one.")
