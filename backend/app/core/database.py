import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

BACKEND_DIR = Path(__file__).resolve().parents[2]
DATABASE_FILE = BACKEND_DIR / "attendance.db"


def get_database_url() -> str:
    """DATABASE_URL from the environment (e.g. a Neon Postgres URL), or a local SQLite file."""
    url = (os.getenv("DATABASE_URL") or "").strip()
    if not url:
        return f"sqlite:///{DATABASE_FILE.as_posix()}"
    # Use the psycopg (v3) driver explicitly; hosts hand out postgres:// or postgresql:// URLs.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def engine_options(url: str) -> dict:
    """create_engine options for SQLite locally or hosted Postgres (Neon, or Supabase's pooler)."""
    if url.startswith("sqlite"):
        return {"connect_args": {"check_same_thread": False}}
    return {
        # pool_pre_ping reconnects after Neon's free tier suspends an idle database.
        "pool_pre_ping": True,
        "pool_recycle": 300,
        # No server-side prepared statements: they break behind PgBouncer-style poolers (Supabase).
        "connect_args": {"prepare_threshold": None},
    }


SQLALCHEMY_DATABASE_URL = get_database_url()
engine = create_engine(SQLALCHEMY_DATABASE_URL, **engine_options(SQLALCHEMY_DATABASE_URL))

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def dialect_insert(db, model):
    """An INSERT that supports ON CONFLICT, on Postgres (hosted) and SQLite (local, tests)."""
    dialect = postgresql if db.get_bind().dialect.name == "postgresql" else sqlite
    return dialect.insert(model)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
