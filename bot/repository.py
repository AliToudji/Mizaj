"""All SQL queries used by the bot, kept in one place."""

from __future__ import annotations

import asyncpg

from .formatting import display_name
from .i18n import resolve_language
from .models import (
    PostRecord,
    RatingRecord,
    UserPayload,
    UserRecord,
    UserStats,
    WorkRecord,
)

_USER_COLUMNS = """
    id, telegram_id, username, first_name, last_name, language_code,
    is_premium, is_bot, allows_write_to_pm, photo_url, preferred_language,
    status, role, last_init_data_at, created_at, updated_at, last_seen_at
"""

_INSERT_USER = f"""
INSERT INTO users (
    telegram_id, username, first_name, last_name, language_code,
    is_premium, is_bot, allows_write_to_pm, photo_url,
    preferred_language, last_init_data_at, last_seen_at
) VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8, FALSE), $9, $10, $11, now())
ON CONFLICT (telegram_id) DO NOTHING
RETURNING {_USER_COLUMNS}
"""

_UPDATE_USER = f"""
UPDATE users SET
    username = $2,
    first_name = $3,
    last_name = $4,
    language_code = COALESCE($5, language_code),
    is_premium = $6,
    is_bot = $7,
    allows_write_to_pm = COALESCE($8, allows_write_to_pm),
    photo_url = COALESCE($9, photo_url),
    last_init_data_at = COALESCE($10, last_init_data_at),
    last_seen_at = now()
WHERE telegram_id = $1
RETURNING {_USER_COLUMNS}
"""


def _user_from_row(row: asyncpg.Record) -> UserRecord:
    return UserRecord(**dict(row))


async def upsert_user(
    pool: asyncpg.Pool,
    payload: UserPayload,
) -> tuple[UserRecord, bool]:
    """Insert a new user or refresh Telegram-owned fields.

    Returns the stored record and whether it was created by this call.
    """

    async with pool.acquire() as connection:
        async with connection.transaction():
            row = await connection.fetchrow(
                _INSERT_USER,
                payload.telegram_id,
                payload.username,
                payload.first_name,
                payload.last_name,
                payload.language_code,
                payload.is_premium,
                payload.is_bot,
                payload.allows_write_to_pm,
                payload.photo_url,
                resolve_language(payload.language_code),
                payload.last_init_data_at,
            )
            if row is not None:
                return _user_from_row(row), True

            row = await connection.fetchrow(
                _UPDATE_USER,
                payload.telegram_id,
                payload.username,
                payload.first_name,
                payload.last_name,
                payload.language_code,
                payload.is_premium,
                payload.is_bot,
                payload.allows_write_to_pm,
                payload.photo_url,
                payload.last_init_data_at,
            )
            if row is None:
                raise RuntimeError("failed to upsert user")
            return _user_from_row(row), False


async def get_user(pool: asyncpg.Pool, telegram_id: int) -> UserRecord | None:
    row = await pool.fetchrow(
        f"SELECT {_USER_COLUMNS} FROM users WHERE telegram_id = $1",
        telegram_id,
    )
    return _user_from_row(row) if row is not None else None


async def set_language(
    pool: asyncpg.Pool,
    telegram_id: int,
    language: str,
) -> UserRecord | None:
    if language not in ("ar", "en"):
        raise ValueError("unsupported language")
    row = await pool.fetchrow(
        f"""
        UPDATE users SET preferred_language = $2
        WHERE telegram_id = $1
        RETURNING {_USER_COLUMNS}
        """,
        telegram_id,
        language,
    )
    return _user_from_row(row) if row is not None else None


async def get_stats(pool: asyncpg.Pool, telegram_id: int) -> UserStats | None:
    row = await pool.fetchrow(
        """
        SELECT works_count, posts_count, ratings_given, ratings_received,
               average_rating, total_users
        FROM user_stats
        WHERE telegram_id = $1
        """,
        telegram_id,
    )
    return UserStats(**dict(row)) if row is not None else None


async def count_users(pool: asyncpg.Pool) -> int:
    value = await pool.fetchval("SELECT count(*) FROM users")
    return int(value or 0)


async def list_works(
    pool: asyncpg.Pool,
    telegram_id: int,
    limit: int = 10,
) -> list[WorkRecord]:
    rows = await pool.fetch(
        """
        SELECT w.id, w.title, w.status, w.created_at
        FROM works w
        JOIN users u ON u.id = w.owner_id
        WHERE u.telegram_id = $1 AND w.status <> 'archived'
        ORDER BY w.created_at DESC
        LIMIT $2
        """,
        telegram_id,
        limit,
    )
    return [WorkRecord(**dict(row)) for row in rows]


async def list_posts(
    pool: asyncpg.Pool,
    telegram_id: int,
    limit: int = 10,
) -> list[PostRecord]:
    rows = await pool.fetch(
        """
        SELECT p.id, p.body, p.status, p.created_at
        FROM posts p
        JOIN users u ON u.id = p.author_id
        WHERE u.telegram_id = $1 AND p.status <> 'hidden'
        ORDER BY p.created_at DESC
        LIMIT $2
        """,
        telegram_id,
        limit,
    )
    return [PostRecord(**dict(row)) for row in rows]


def _rating_from_row(row: asyncpg.Record) -> RatingRecord:
    return RatingRecord(
        score=int(row["score"]),
        comment=row["comment"],
        created_at=row["created_at"],
        name=display_name(row["first_name"], row["last_name"]),
        username=row["username"],
    )


async def list_received_ratings(
    pool: asyncpg.Pool,
    telegram_id: int,
    limit: int = 5,
) -> list[RatingRecord]:
    rows = await pool.fetch(
        """
        SELECT r.score, r.comment, r.created_at,
               u.first_name, u.last_name, u.username
        FROM ratings r
        JOIN users u ON u.id = r.from_user_id
        WHERE r.to_user_id = (SELECT id FROM users WHERE telegram_id = $1)
        ORDER BY r.created_at DESC
        LIMIT $2
        """,
        telegram_id,
        limit,
    )
    return [_rating_from_row(row) for row in rows]


async def list_given_ratings(
    pool: asyncpg.Pool,
    telegram_id: int,
    limit: int = 5,
) -> list[RatingRecord]:
    rows = await pool.fetch(
        """
        SELECT r.score, r.comment, r.created_at,
               u.first_name, u.last_name, u.username
        FROM ratings r
        JOIN users u ON u.id = r.to_user_id
        WHERE r.from_user_id = (SELECT id FROM users WHERE telegram_id = $1)
        ORDER BY r.created_at DESC
        LIMIT $2
        """,
        telegram_id,
        limit,
    )
    return [_rating_from_row(row) for row in rows]
