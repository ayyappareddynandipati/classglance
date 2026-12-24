import hashlib
import hmac
import secrets
from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core import config, security
from app.core.database import get_db
from app.models.models import PasswordResetOTP, Student, User, now_ist
from app.schemas.auth import OTPRequest, OTPResetConfirm
from app.services.attempt_limit import clear_attempts, client_ip, over_limit
from app.services.email_service import send_password_reset_otp_email
from app.services.password_rules import check_lasting_password

router = APIRouter()

OTP_EXPIRE_MINUTES = 10

# Counted per account and network address, so one person's wrong tries don't lock out others.
LOGIN_TRIES = 10
LOGIN_WINDOW = timedelta(minutes=15)
OTP_TRIES = 5  # wrong tries before a code stops working
OTPS_PER_HOUR = 5  # codes sent per account
INVALID_OTP = f"Invalid or expired OTP. A code stops working after {OTP_TRIES} wrong tries."


def _hash_otp(otp: str) -> str:
    return hashlib.sha256(otp.encode("utf-8")).hexdigest()


def _resolve_user_email(db: Session, user: User) -> str:
    if user.email:
        return user.email.strip().lower()
    if user.role == "student":
        student = db.query(Student).filter(Student.roll_number == user.username).first()
        if student and student.email:
            return student.email.strip().lower()
    return ""


def _resolve_user_full_name(db: Session, user: User) -> str | None:
    if user.full_name and user.full_name.strip():
        return user.full_name.strip()
    if user.role == "student":
        student = db.query(Student).filter(Student.roll_number == user.username).first()
        if student and student.name:
            return student.name.strip()
    return None


@router.post("/token")
def login_for_access_token(
    request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    username = (form_data.username or "").strip()
    attempt = ("login", username, client_ip(request))
    if over_limit(db, *attempt, limit=LOGIN_TRIES, window=LOGIN_WINDOW):
        raise HTTPException(status_code=429, detail="Too many wrong passwords. Try again in 15 minutes.")
    user = db.query(User).filter(User.username == username).first()
    # Demo accounts sign in only through /auth/demo-login.
    if not user or user.is_demo or not security.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    clear_attempts(db, *attempt)
    access_token_expires = timedelta(minutes=config.settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = security.create_access_token(
        data={"sub": user.username, "role": user.role}, expires_delta=access_token_expires
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
        "full_name": _resolve_user_full_name(db, user),
        "first_login": bool(user.first_login),
    }


@router.post("/demo-login")
def demo_login(db: Session = Depends(get_db)):
    """One click into the read-only live demo: a session for each demo role."""
    if not config.settings.DEMO_MODE:
        raise HTTPException(status_code=404, detail="Not Found")
    from app.demo.seed import DEMO_USERNAMES

    users = db.query(User).filter(User.is_demo == 1, User.username.in_(DEMO_USERNAMES)).all()
    if len(users) != len(DEMO_USERNAMES):
        raise HTTPException(status_code=503, detail="Demo data is not set up yet")
    expires = timedelta(minutes=config.settings.DEMO_TOKEN_EXPIRE_MINUTES)
    sessions = {
        user.role: {
            "access_token": security.create_access_token(
                data={"sub": user.username, "role": user.role}, expires_delta=expires
            ),
            "token_type": "bearer",
            "username": user.username,
            "full_name": user.full_name,
            "role": user.role,
        }
        for user in users
    }
    return {"sessions": sessions}


@router.post("/request-otp")
def request_password_reset_otp(
    payload: OTPRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Send a short-lived 6-digit OTP when both username and registered email match."""
    username = (payload.username or "").strip()
    email = (payload.email or "").strip().lower()
    generic_response = {"message": "If the username and email match our records, a 6-digit OTP has been sent (at most 5 an hour)."}

    if not username or not email:
        raise HTTPException(status_code=400, detail="Username and email are required")

    user = db.query(User).filter(User.username == username).first()
    if not user or user.is_demo:
        return generic_response

    registered_email = _resolve_user_email(db, user)
    if not registered_email or not hmac.compare_digest(registered_email, email):
        return generic_response

    # Same reply as always, so it does not reveal that the account exists.
    if over_limit(db, "otp-request", user.id, limit=OTPS_PER_HOUR, window=timedelta(hours=1)):
        return generic_response

    # Invalidate prior unused OTPs for this user.
    db.query(PasswordResetOTP).filter(PasswordResetOTP.user_id == user.id, PasswordResetOTP.used == 0).update(
        {"used": 1}
    )

    otp = f"{secrets.randbelow(1_000_000):06d}"
    db.add(
        PasswordResetOTP(
            user_id=user.id,
            otp_hash=_hash_otp(otp),
            expires_at=now_ist() + timedelta(minutes=OTP_EXPIRE_MINUTES),
            used=0,
        )
    )
    db.commit()

    background_tasks.add_task(send_password_reset_otp_email, registered_email, user.username, otp)
    return generic_response


@router.post("/reset-password-otp")
def reset_password_with_otp(payload: OTPResetConfirm, request: Request, db: Session = Depends(get_db)):
    username = (payload.username or "").strip()
    otp = (payload.otp or "").strip()
    new_password = payload.new_password or ""

    if not username or not otp:
        raise HTTPException(status_code=400, detail="Username and OTP are required")
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise HTTPException(status_code=400, detail=INVALID_OTP)

    now = now_ist()
    otp_record = (
        db.query(PasswordResetOTP)
        .filter(
            PasswordResetOTP.user_id == user.id,
            PasswordResetOTP.used == 0,
            PasswordResetOTP.expires_at >= now,
        )
        .order_by(PasswordResetOTP.id.desc())
        .first()
    )
    if (
        not otp_record
        or over_limit(db, "otp", otp_record.id, limit=OTP_TRIES, window=timedelta(minutes=OTP_EXPIRE_MINUTES))
        or not hmac.compare_digest(otp_record.otp_hash, _hash_otp(otp))
    ):
        raise HTTPException(status_code=400, detail=INVALID_OTP)

    check_lasting_password(db, user, new_password)  # a refused password does not use up the code
    user.hashed_password = security.get_password_hash(new_password)
    user.first_login = 0
    otp_record.used = 1
    db.commit()
    clear_attempts(db, "login", username, client_ip(request))
    return {"message": "Password reset successfully"}
