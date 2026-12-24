import logging
import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv
from fastapi import Depends, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api import attendance, audit, auth, demo, sections, students, timetable, users
from app.api.deps import (
    PASSWORD_CHANGE_MESSAGE,
    READ_ONLY_MESSAGE,
    PasswordChangeRequiredError,
    ReadOnlyDemoError,
)
from app.core import config
from app.core.database import get_db

# Load environment variables from .env file
load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title=config.settings.PROJECT_NAME, version="1.0.0")

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc):
    logger.warning("Validation error: %s", exc)
    return JSONResponse(
        status_code=422,
        content={"detail": str(exc)},
    )

@app.exception_handler(ReadOnlyDemoError)
async def read_only_demo_handler(request, exc):
    return JSONResponse(status_code=403, content={"detail": READ_ONLY_MESSAGE, "readOnly": True})

@app.exception_handler(PasswordChangeRequiredError)
async def password_change_required_handler(request, exc):
    return JSONResponse(status_code=403, content={"detail": PASSWORD_CHANGE_MESSAGE, "passwordChangeRequired": True})

@app.exception_handler(IntegrityError)
async def already_exists_handler(request, exc):
    # Two people saved the same roll number, username or section name at the same moment.
    logger.warning("Refused by the database: %s", type(exc.orig).__name__)
    return JSONResponse(status_code=409, content={"detail": "This already exists. Refresh the page and check."})

# CORS: comma-separated list in CORS_ORIGINS (e.g. your Vercel URL), local dev ports by default
origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STATIC_DIR = Path(__file__).resolve().parents[1] / "static"
try:
    STATIC_DIR.mkdir(exist_ok=True)
except OSError:
    pass
if STATIC_DIR.is_dir():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(students.router, prefix="/students", tags=["students"])
app.include_router(attendance.router, prefix="/attendance", tags=["attendance"])
app.include_router(sections.router, prefix="/sections", tags=["sections"])
app.include_router(timetable.router, prefix="/timetable", tags=["timetable"])
app.include_router(audit.router, prefix="/audit-logs", tags=["audit-logs"])
app.include_router(demo.router, prefix="/demo", tags=["demo"])

@app.get("/")
def read_root():
    return {"message": "ClassGlance API is running"}


@app.get("/health")
def health():
    """Liveness for Render's health check and the keep-alive ping. No database query,
    so frequent pings don't keep a free Neon database awake."""
    return {"status": "ok"}


@app.get("/health/db")
def health_db(db: Session = Depends(get_db)):
    """Readiness: one SELECT 1. Answers 503 without connection details if the database is down."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        logging.getLogger(__name__).exception("Database health check failed")
        return JSONResponse(status_code=503, content={"status": "error", "database": "unreachable"})
    return {"status": "ok", "database": "ok"}

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
