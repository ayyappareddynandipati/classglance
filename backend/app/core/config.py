import os

from dotenv import load_dotenv
from pydantic import BaseConfig

# Load backend/.env before settings are read (see backend/.env.example)
load_dotenv()

# Local-development fallback only. A hosted deployment refuses to start with it.
DEV_SECRET_KEY = "YOUR_SUPER_SECRET_KEY_CHANGE_ME"


def is_hosted(environ=os.environ) -> bool:
    """True when DATABASE_URL points at a real database server (Neon, Supabase...), not local SQLite."""
    url = (environ.get("DATABASE_URL") or "").strip()
    return bool(url) and not url.startswith("sqlite")


def check_hosted_secrets(environ=os.environ) -> None:
    """Stop a hosted deployment from signing login tokens with the public development key."""
    secret = (environ.get("SECRET_KEY") or "").strip()
    if is_hosted(environ) and (not secret or secret == DEV_SECRET_KEY):
        raise RuntimeError(
            "SECRET_KEY must be set to a long random value on a hosted deployment "
            "(render.yaml generates one). Refusing to start with the development key."
        )



class Settings(BaseConfig):
    PROJECT_NAME: str = "ClassGlance"
    API_V1_STR: str = "/api/v1"
    # Set SECRET_KEY in backend/.env; the fallback is for local development only
    SECRET_KEY: str = (os.getenv("SECRET_KEY") or "").strip() or DEV_SECRET_KEY
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    # Live demo: read-only demo accounts and seeded data. Only on a demo-only deployment.
    DEMO_MODE: bool = (os.getenv("DEMO_MODE") or "").strip().lower() == "true"
    DEMO_REFRESH_KEY: str | None = os.getenv("DEMO_REFRESH_KEY") or None
    # Secret for scheduled calls (cron-job.org, GitHub Actions): sent as "Authorization: Bearer <CRON_SECRET>".
    CRON_SECRET: str | None = os.getenv("CRON_SECRET") or None
    # Demo visitors stay signed in for a day instead of being dropped after ACCESS_TOKEN_EXPIRE_MINUTES.
    DEMO_TOKEN_EXPIRE_MINUTES: int = 24 * 60

    # Simple way to get settings
    class Config:
        case_sensitive = True


check_hosted_secrets()
settings = Settings()
