from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_ENV: str = "development"
    DATABASE_URL: str = (
        "postgresql+psycopg://stockforge_app:stockforge_app_pass@db:5432/stockforge"
    )
    REDIS_URL: str = "redis://redis:6379/0"
    USE_CELERY: bool = True
    JWT_SECRET: str = "stockforge_dev_jwt_secret_change_in_prod_32bytes"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 1440
    CORS_ORIGINS: str = "http://localhost:5173"
    SMTP_ENABLED: bool = True
    SMTP_HOST: str = "mailpit"
    SMTP_PORT: int = 1025
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = False
    SMTP_FROM: str = "alerts@stockforge.io"
    REPORTS_DIR: str = "/app/storage/reports"
    PUBLIC_API_BASE_URL: str = "http://localhost:8000/api"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()