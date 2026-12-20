import os

from dotenv import load_dotenv
from pydantic import BaseConfig

# Load backend/.env before settings are read (see backend/.env.example)
load_dotenv()


class Settings(BaseConfig):
    PROJECT_NAME: str = "ClassGlance"
    API_V1_STR: str = "/api/v1"
    # Set SECRET_KEY in backend/.env; the fallback is for local development only
    SECRET_KEY: str = os.getenv("SECRET_KEY") or "YOUR_SUPER_SECRET_KEY_CHANGE_ME"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    # Live demo: read-only demo accounts and seeded data. Only on a demo-only deployment.
    DEMO_MODE: bool = (os.getenv("DEMO_MODE") or "").strip().lower() == "true"
    DEMO_REFRESH_KEY: str | None = os.getenv("DEMO_REFRESH_KEY") or None
    # Demo visitors stay signed in for a day instead of being dropped after ACCESS_TOKEN_EXPIRE_MINUTES.
    DEMO_TOKEN_EXPIRE_MINUTES: int = 24 * 60

    # Simple way to get settings
    class Config:
        case_sensitive = True


settings = Settings()
