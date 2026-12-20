"""Create the database tables and the first admin account.

Safe to run on every deploy: it never changes an existing admin's password.
Set ADMIN_PASSWORD in the environment for any hosted deployment; without it the
local-development default "admin123" is used and must be changed on first login.
"""

import os
import sys
from pathlib import Path

if __package__ is None or __package__ == "":
    sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models import models  # noqa: F401  (registers all tables on Base.metadata)
from app.models.models import User

DEFAULT_DEV_PASSWORD = "admin123"


def init():
    Base.metadata.create_all(bind=engine)
    username = (os.getenv("ADMIN_USERNAME") or "admin").strip()
    password = os.getenv("ADMIN_PASSWORD") or DEFAULT_DEV_PASSWORD

    db = SessionLocal()
    try:
        if db.query(User).filter(User.username == username).first():
            print(f"Admin '{username}' already exists; password left unchanged.")
            return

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
