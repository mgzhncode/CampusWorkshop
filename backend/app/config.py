from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Loaded from environment variables / backend/.env (never committed)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str
    jwt_expire_minutes: int = 60 * 24 * 7
    cors_origins: str = "*"  # comma-separated list, e.g. http://localhost:5500
    rate_limit_enabled: bool = True


settings = Settings()
