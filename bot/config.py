"""Environment-based configuration for the Mizaj bot."""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

_ALLOWED_LOG_LEVELS = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}


@dataclass(frozen=True, slots=True)
class Settings:
    """Runtime settings loaded from the environment."""

    bot_token: str
    database_url: str
    catalog_database_url: str | None = None
    app_env: str = "production"
    log_level: str = "INFO"
    webapp_enabled: bool = False
    webapp_host: str = "127.0.0.1"
    webapp_port: int = 8081
    webapp_origin: str | None = None
    init_data_max_age: int = 86400


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc


def load_settings() -> Settings:
    """Load and validate settings without ever logging their values."""

    load_dotenv()

    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not token:
        raise RuntimeError("TELEGRAM_BOT_TOKEN is required")
    if not database_url:
        raise RuntimeError("DATABASE_URL is required")

    log_level = os.getenv("LOG_LEVEL", "INFO").strip().upper() or "INFO"
    if log_level not in _ALLOWED_LOG_LEVELS:
        log_level = "INFO"

    port = _env_int("WEBAPP_PORT", 8081)
    if not 1 <= port <= 65535:
        raise RuntimeError("WEBAPP_PORT must be between 1 and 65535")

    max_age = _env_int("INIT_DATA_MAX_AGE", 86400)
    if max_age <= 0:
        raise RuntimeError("INIT_DATA_MAX_AGE must be positive")

    origin = os.getenv("WEBAPP_ORIGIN", "").strip() or None
    catalog_database_url = os.getenv("CATALOG_DATABASE_URL", "").strip() or None

    return Settings(
        bot_token=token,
        database_url=database_url,
        catalog_database_url=catalog_database_url,
        app_env=os.getenv("APP_ENV", "production").strip() or "production",
        log_level=log_level,
        webapp_enabled=_env_bool("WEBAPP_ENABLED", False),
        webapp_host=os.getenv("WEBAPP_HOST", "127.0.0.1").strip() or "127.0.0.1",
        webapp_port=port,
        webapp_origin=origin,
        init_data_max_age=max_age,
    )
