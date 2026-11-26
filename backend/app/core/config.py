import os
from functools import lru_cache
from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]  # mailmind-ai/backend
ROOT_DIR = BASE_DIR.parent  # mailmind-ai


def _find_env_file() -> str:
    backend_env = BASE_DIR / ".env"
    root_env = ROOT_DIR / ".env"
    if backend_env.exists():
        return str(backend_env)
    if root_env.exists():
        return str(root_env)
    return str(backend_env)


def _is_placeholder(val: Optional[str]) -> bool:
    if not val:
        return True
    v = val.strip().lower()
    return (
        v == ""
        or v.startswith("your-")
        or v.startswith("replace-with")
        or "your-project-ref" in v
        or v.startswith("sk-your-")
    )


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_find_env_file(),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "MailMind AI"
    APP_ENV: str = "development"
    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_URL: str = "http://localhost:8000"

    # Security
    SECRET_KEY: str = "dev-insecure-secret-key-change-in-production-32chars"
    ENCRYPTION_KEY: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    DEMO_MODE_ENABLED: bool = True

    # Database & Supabase
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'mailmind.db').as_posix()}"
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""

    # Google OAuth 2.0 & Gmail
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/auth/google/callback"

    # AI Provider ("gemini" or "openai")
    AI_PROVIDER: str = "gemini"
    AI_MODEL: str = ""
    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""

    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 60

    @property
    def is_google_configured(self) -> bool:
        return not _is_placeholder(self.GOOGLE_CLIENT_ID) and not _is_placeholder(
            self.GOOGLE_CLIENT_SECRET
        )

    @property
    def is_supabase_configured(self) -> bool:
        return (
            not _is_placeholder(self.SUPABASE_URL)
            and not _is_placeholder(self.SUPABASE_SERVICE_ROLE_KEY)
        )

    @property
    def is_gemini_configured(self) -> bool:
        return not _is_placeholder(self.GEMINI_API_KEY)

    @property
    def is_openai_configured(self) -> bool:
        return not _is_placeholder(self.OPENAI_API_KEY)

    def is_ai_configured(self, provider: Optional[str] = None) -> bool:
        target = (provider or self.AI_PROVIDER or "gemini").lower()
        if target == "openai":
            return self.is_openai_configured
        if target == "gemini":
            return self.is_gemini_configured
        return False

    @property
    def cors_origins(self) -> list[str]:
        origins = {
            self.FRONTEND_URL.rstrip("/"),
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
        }
        return sorted(origins)


@lru_cache()
def get_settings() -> Settings:
    return Settings()
