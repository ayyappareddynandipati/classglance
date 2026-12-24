from typing import Optional, Set

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import get_db
from app.models.models import FacultySection, User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")

READ_ONLY_MESSAGE = "This is a read-only demo. Changes are turned off."
PASSWORD_CHANGE_MESSAGE = "Change your first password before you continue."
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
# The only writes a demo user may make: ones that change nothing.
DEMO_WRITE_ALLOWLIST = {("POST", "/attendance/demo-preview")}


class ReadOnlyDemoError(Exception):
    """A demo user tried to change something; main.py turns this into a 403 with readOnly: true."""


class PasswordChangeRequiredError(Exception):
    """The first password is still in use; main.py turns this into a 403 with passwordChangeRequired: true."""


def get_signed_in_user(request: Request, token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    """The user behind the token, even before the first password is changed. Only for changing it."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, config.settings.SECRET_KEY, algorithms=[config.settings.ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception from None
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise credentials_exception
    if user.is_demo and request.method not in SAFE_METHODS and (request.method, request.url.path) not in DEMO_WRITE_ALLOWLIST:
        raise ReadOnlyDemoError()
    return user


def get_current_user(user: User = Depends(get_signed_in_user)):
    """Every other route goes through here, so a first password opens nothing."""
    if user.first_login:
        raise PasswordChangeRequiredError()
    return user

def get_current_active_admin(current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not enough permissions. Admin access required.")
    return current_user

def get_current_active_student(current_user: User = Depends(get_current_user)):
    if current_user.role != "student":
        raise HTTPException(status_code=403, detail="Not enough permissions. Student access required.")
    return current_user

def get_current_staff(current_user: User = Depends(get_current_user)):
    """Faculty or Admin: the roles that run attendance sessions and read reports."""
    if current_user.role not in ("faculty", "admin"):
        raise HTTPException(status_code=403, detail="Not enough permissions. Faculty or admin access required.")
    return current_user


def get_faculty_assigned_section_ids(db: Session, user: User) -> Optional[Set[int]]:
    """Return assigned section IDs for restricted faculty, or None for non-faculty roles."""
    if user.role != "faculty":
        return None
    rows = db.query(FacultySection.section_id).filter(FacultySection.user_id == user.id).all()
    if not rows:
        return set()
    return {row[0] for row in rows}


def ensure_section_access(db: Session, user: User, section_id: int) -> None:
    """Reject faculty access to sections outside their explicit assignments."""
    assigned = get_faculty_assigned_section_ids(db, user)
    if assigned is not None and section_id not in assigned:
        raise HTTPException(status_code=403, detail="Not authorized for this section")
