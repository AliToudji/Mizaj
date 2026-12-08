"""PostgreSQL connection pool and migration runner."""

from __future__ import annotations

import logging
from pathlib import Path

import asyncpg

from .config import Settings

logger = logging.getLogger(__name__)

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


async def create_pool(settings: Settings) -> asyncpg.Pool:
    """Create a small pool suitable for a single bot process."""

    return await asyncpg.create_pool(
        dsn=settings.database_url,
        min_size=1,
        max_size=5,
        command_timeout=30,
        server_settings={"application_name": "mizaj-bot"},
    )


async def create_catalog_pool(settings: Settings) -> asyncpg.Pool | None:
    """Open the read/write catalog pool when it is configured."""

    if not settings.catalog_database_url:
        return None
    return await asyncpg.create_pool(
        dsn=settings.catalog_database_url,
        min_size=1,
        max_size=5,
        command_timeout=30,
        server_settings={"application_name": "mizaj-bot-catalog"},
    )


async def migrate(pool: asyncpg.Pool) -> int:
    """Apply pending SQL migrations and return how many were applied."""

    async with pool.acquire() as connection:
        await connection.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        rows = await connection.fetch("SELECT version FROM schema_migrations")
        applied = {row["version"] for row in rows}

        count = 0
        for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
            version = path.stem
            if version in applied:
                continue
            sql = path.read_text(encoding="utf-8")
            async with connection.transaction():
                await connection.execute(sql)
                await connection.execute(
                    "INSERT INTO schema_migrations (version) VALUES ($1)",
                    version,
                )
            logger.info("Applied database migration %s", version)
            count += 1
        return count
