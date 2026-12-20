"""Create the database tables and the first admin account.

Safe to run on every deploy: it never changes an existing admin's password.
Locally, without ADMIN_PASSWORD, the development default "admin123" is used and must be
changed on first login. A hosted deployment (Postgres DATABASE_URL) refuses to create the
admin without a real ADMIN_PASSWORD.
"""

import os
import sys
from pathlib import Path

if __package__ is None or __package__ == "":
    sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.core.config import is_hosted
from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models import models  # noqa: F401  (registers all tables on Base.metadata)
from app.models.models import User

DEFAULT_DEV_PASSWORD = "admin123"


def admin_password(environ=os.environ) -> str:
    """The first admin's password: ADMIN_PASSWORD, or the dev default only for local SQLite."""
    password = environ.get("ADMIN_PASSWORD") or ""
    if is_hosted(environ):
        if not password or password == DEFAULT_DEV_PASSWORD:
            raise RuntimeError("Set ADMIN_PASSWORD (not the development default) before creating the hosted admin.")
        return password
    return password or DEFAULT_DEV_PASSWORD


def init():
    Base.metadata.create_all(bind=engine)
    username = (os.getenv("ADMIN_USERNAME") or "admin").strip()
    db = SessionLocal()
    try:
        if db.query(User).filter(User.username == username).first():
            print(f"Admin '{username}' already exists; password left unchanged.")
            return

        password = admin_password()
        db.add(User(username=username, hashed_password=get_password_hash(password), role="admin", first_login=1))
        db.commit()
        if password == DEFAULT_DEV_PASSWORD:
            print(f"Admin '{username}' created with the local default password. Set ADMIN_PASSWORD when hosting.")
        else:
            print(f"Admin '{username}' created with the password from ADMIN_PASSWORD.")
    finally:
        db.close()


if __name__ == "__main__":
    init()
