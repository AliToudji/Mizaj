"""All SQL queries used by the bot, kept in one place."""

from __future__ import annotations

import json

import asyncpg

from .formatting import display_name
from .geo import bounding_box, clamp_radius, valid_coordinates
from .i18n import resolve_language
from .models import (
    CatalogBusiness,
    CatalogImage,
    CatalogReview,
    CatalogStats,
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


# ---------------------------------------------------------------------------
# Catalog (mizaj_app): businesses, images, reviews, and favorites.
# ---------------------------------------------------------------------------

_CATALOG_COLUMNS = """
    b.id::text AS id,
    b.name,
    b.slug,
    b.kind,
    b.category,
    b.city,
    b.address,
    b.description,
    b.contacts,
    b.opening_hours,
    b.latitude,
    b.longitude,
    b.source,
    b.source_url,
    b.attribution,
    coalesce(s.rating, 0)::float AS rating,
    coalesce(s.review_count, 0)::int AS review_count,
    ci.url AS cover_image_url,
    ci.attribution AS cover_image_attribution,
    CASE
      WHEN $1::uuid IS NULL THEN false
      ELSE EXISTS (
        SELECT 1 FROM favorites f
        WHERE f.business_id = b.id AND f.user_id = $1::uuid
      )
    END AS is_favorite
"""

_CATALOG_FROM = """
    FROM businesses b
    LEFT JOIN business_stats s ON s.id = b.id
    LEFT JOIN LATERAL (
      SELECT bi.url, bi.attribution
      FROM business_images bi
      WHERE bi.business_id = b.id AND bi.is_cover = true
      ORDER BY bi.sort_order ASC, bi.created_at ASC
      LIMIT 1
    ) ci ON true
"""


def _contacts(value: object) -> dict[str, str]:
    if isinstance(value, dict):
        return {str(key): str(item) for key, item in value.items()}
    if isinstance(value, str) and value:
        try:
            parsed = json.loads(value)
        except ValueError:
            return {}
        if isinstance(parsed, dict):
            return {str(key): str(item) for key, item in parsed.items()}
    return {}


def _catalog_business(row: asyncpg.Record) -> CatalogBusiness:
    data = dict(row)
    # ``count(*) OVER ()`` companions are not part of the dataclass.
    data.pop("total_count", None)
    data["contacts"] = _contacts(data.get("contacts"))
    return CatalogBusiness(**data)


def _row_total(row: asyncpg.Record) -> int:
    try:
        return int(row["total_count"] or 0)
    except (KeyError, IndexError, TypeError, ValueError):
        return 0


async def ensure_catalog_user(pool: asyncpg.Pool, payload: UserPayload) -> str:
    """Create the matching mizaj_app user and return its UUID."""

    row = await pool.fetchrow(
        """
        INSERT INTO users (
          telegram_id, first_name, last_name, username, language_code,
          photo_url, is_premium
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (telegram_id) DO UPDATE SET
          first_name = excluded.first_name,
          last_name = excluded.last_name,
          username = excluded.username,
          language_code = coalesce(excluded.language_code, users.language_code),
          photo_url = coalesce(excluded.photo_url, users.photo_url),
          is_premium = excluded.is_premium,
          last_seen_at = now()
        RETURNING id::text AS id
        """,
        payload.telegram_id,
        payload.first_name,
        payload.last_name,
        payload.username,
        payload.language_code,
        payload.photo_url,
        payload.is_premium,
    )
    if row is None:
        raise RuntimeError("failed to upsert catalog user")
    return str(row["id"])


async def get_catalog_stats(pool: asyncpg.Pool) -> CatalogStats:
    row = await pool.fetchrow(
        """
        SELECT
          (SELECT count(*)::int FROM businesses WHERE status = 'published') AS businesses,
          (SELECT count(*)::int FROM reviews WHERE status = 'published') AS reviews,
          (SELECT count(*)::int FROM users) AS people
        """
    )
    if row is None:
        return CatalogStats(businesses=0, reviews=0, people=0)
    return CatalogStats(**dict(row))


async def list_catalog_categories(
    pool: asyncpg.Pool,
    limit: int = 12,
) -> list[tuple[str, int]]:
    rows = await pool.fetch(
        """
        SELECT category, count(*)::int AS count
        FROM businesses
        WHERE status = 'published'
        GROUP BY category
        ORDER BY count DESC, category ASC
        LIMIT $1
        """,
        limit,
    )
    return [(str(row["category"]), int(row["count"])) for row in rows]


async def list_catalog_cities(
    pool: asyncpg.Pool,
    limit: int = 12,
) -> list[tuple[str, int]]:
    rows = await pool.fetch(
        """
        SELECT city, count(*)::int AS count
        FROM businesses
        WHERE status = 'published' AND city IS NOT NULL AND city <> ''
        GROUP BY city
        ORDER BY count DESC, city ASC
        LIMIT $1
        """,
        limit,
    )
    return [(str(row["city"]), int(row["count"])) for row in rows]


async def list_catalog(
    pool: asyncpg.Pool,
    user_id: str | None,
    *,
    category: str | None = None,
    city: str | None = None,
    kind: str | None = None,
    sort: str = "rating",
    favorites_only: bool = False,
    limit: int = 6,
    offset: int = 0,
) -> tuple[list[CatalogBusiness], int]:
    order_by = {
        "rating": "coalesce(s.rating, 0) DESC, coalesce(s.review_count, 0) DESC, b.name ASC",
        "reviews": "coalesce(s.review_count, 0) DESC, coalesce(s.rating, 0) DESC, b.name ASC",
        "newest": "b.created_at DESC",
        "name": "b.name ASC",
    }.get(sort, "coalesce(s.rating, 0) DESC, coalesce(s.review_count, 0) DESC, b.name ASC")

    filters = """
        b.status = 'published'
        AND ($2::text IS NULL OR b.category = $2)
        AND ($3::text IS NULL OR b.city = $3)
        AND ($4::text IS NULL OR b.kind = $4)
        AND (
          $5::boolean = false OR EXISTS (
            SELECT 1 FROM favorites f
            WHERE f.business_id = b.id AND f.user_id = $1::uuid
          )
        )
    """
    params = [user_id, category, city, kind, favorites_only]
    count = await pool.fetchval(
        f"SELECT count(*)::int FROM businesses b WHERE {filters}",
        *params,
    )
    rows = await pool.fetch(
        f"""
        SELECT {_CATALOG_COLUMNS}
        {_CATALOG_FROM}
        WHERE {filters}
        ORDER BY {order_by}
        LIMIT $6 OFFSET $7
        """,
        *params,
        limit,
        offset,
    )
    return [_catalog_business(row) for row in rows], int(count or 0)


# Great-circle distance in metres. PostGIS is not available in the catalog
# database, so the haversine formula is written out in plain SQL.
def _distance_sql(lat_param: str, lon_param: str) -> str:
    """Haversine distance from ``businesses b`` to the given point params."""

    return f"""
    2 * 6371008.8 * asin(
      least(
        1.0::double precision,
        sqrt(
          power(sin(radians(b.latitude - {lat_param}::double precision) / 2), 2)
          + cos(radians({lat_param}::double precision)) * cos(radians(b.latitude))
            * power(sin(radians(b.longitude - {lon_param}::double precision) / 2), 2)
        )
      )
    )
"""


async def list_catalog_nearby(
    pool: asyncpg.Pool,
    user_id: str | None,
    latitude: float,
    longitude: float,
    *,
    radius_m: int = 5000,
    limit: int = 6,
    offset: int = 0,
    kind: str | None = None,
    category: str | None = None,
) -> tuple[list[CatalogBusiness], int]:
    """Published businesses ordered by distance from a point.

    A cheap latitude/longitude bounding box (index-friendly, see
    ``businesses_geo_idx``) pre-filters the rows; the exact haversine distance
    is then used for the radius filter and the ordering. ``distance_m`` is
    returned on every row.
    """

    if not valid_coordinates(latitude, longitude):
        raise ValueError("invalid coordinates")

    radius = clamp_radius(radius_m)
    safe_limit = max(1, min(50, int(limit)))
    safe_offset = max(0, int(offset))
    min_lat, max_lat, min_lon, max_lon = bounding_box(latitude, longitude, radius)

    rows = await pool.fetch(
        f"""
        WITH nearby AS (
          SELECT
            {_CATALOG_COLUMNS},
            {_distance_sql("$2", "$3")} AS distance_m
          {_CATALOG_FROM}
          WHERE b.status = 'published'
            AND b.latitude IS NOT NULL
            AND b.longitude IS NOT NULL
            AND b.latitude BETWEEN $9::double precision AND $10::double precision
            AND b.longitude BETWEEN $11::double precision AND $12::double precision
            AND ($5::text IS NULL OR b.kind = $5)
            AND ($6::text IS NULL OR b.category = $6)
        )
        SELECT nearby.*, count(*) OVER () AS total_count
        FROM nearby
        WHERE nearby.distance_m <= $4::double precision
        ORDER BY nearby.distance_m ASC, nearby.name ASC
        LIMIT $7 OFFSET $8
        """,
        user_id,
        float(latitude),
        float(longitude),
        radius,
        kind,
        category,
        safe_limit,
        safe_offset,
        min_lat,
        max_lat,
        min_lon,
        max_lon,
    )
    if not rows:
        return [], 0
    return [_catalog_business(row) for row in rows], _row_total(rows[0])


async def count_catalog_nearby(
    pool: asyncpg.Pool,
    latitude: float,
    longitude: float,
    *,
    radius_m: int = 5000,
    kind: str | None = None,
    category: str | None = None,
) -> int:
    """How many published businesses fall inside the radius."""

    if not valid_coordinates(latitude, longitude):
        raise ValueError("invalid coordinates")
    radius = clamp_radius(radius_m)
    min_lat, max_lat, min_lon, max_lon = bounding_box(latitude, longitude, radius)
    value = await pool.fetchval(
        f"""
        SELECT count(*)::int
        FROM businesses b
        WHERE b.status = 'published'
          AND b.latitude IS NOT NULL
          AND b.longitude IS NOT NULL
          AND b.latitude BETWEEN $6::double precision AND $7::double precision
          AND b.longitude BETWEEN $8::double precision AND $9::double precision
          AND ($3::text IS NULL OR b.kind = $3)
          AND ($4::text IS NULL OR b.category = $4)
          AND {_distance_sql("$1", "$2")} <= $5::double precision
        """,
        float(latitude),
        float(longitude),
        kind,
        category,
        radius,
        min_lat,
        max_lat,
        min_lon,
        max_lon,
    )
    return int(value or 0)


async def search_catalog(
    pool: asyncpg.Pool,
    user_id: str | None,
    term: str,
    limit: int = 6,
    offset: int = 0,
) -> tuple[list[CatalogBusiness], int]:
    query = term.strip()
    if not query:
        return [], 0
    count = await pool.fetchval(
        """
        SELECT count(*)::int
        FROM businesses b
        WHERE b.status = 'published'
          AND (
            b.name ILIKE '%' || $1 || '%' OR
            b.category ILIKE '%' || $1 || '%' OR
            coalesce(b.city, '') ILIKE '%' || $1 || '%' OR
            coalesce(b.description, '') ILIKE '%' || $1 || '%'
          )
        """,
        query,
    )
    rows = await pool.fetch(
        f"""
        SELECT {_CATALOG_COLUMNS}
        {_CATALOG_FROM}
        WHERE b.status = 'published'
          AND (
            b.name ILIKE '%' || $2 || '%' OR
            b.category ILIKE '%' || $2 || '%' OR
            coalesce(b.city, '') ILIKE '%' || $2 || '%' OR
            coalesce(b.description, '') ILIKE '%' || $2 || '%'
          )
        ORDER BY coalesce(s.rating, 0) DESC, coalesce(s.review_count, 0) DESC, b.name ASC
        LIMIT $3 OFFSET $4
        """,
        user_id,
        query,
        limit,
        offset,
    )
    return [_catalog_business(row) for row in rows], int(count or 0)


async def get_catalog_business(
    pool: asyncpg.Pool,
    user_id: str | None,
    id_or_slug: str,
) -> CatalogBusiness | None:
    row = await pool.fetchrow(
        f"""
        SELECT {_CATALOG_COLUMNS}
        {_CATALOG_FROM}
        WHERE b.status = 'published'
          AND (b.id::text = $2 OR b.slug = $2)
        LIMIT 1
        """,
        user_id,
        id_or_slug,
    )
    return _catalog_business(row) if row is not None else None


async def list_catalog_images(
    pool: asyncpg.Pool,
    business_id: str,
    limit: int = 3,
) -> list[CatalogImage]:
    rows = await pool.fetch(
        """
        SELECT url, caption, attribution, license
        FROM business_images
        WHERE business_id = $1::uuid
        ORDER BY is_cover DESC, sort_order ASC, created_at ASC
        LIMIT $2
        """,
        business_id,
        limit,
    )
    return [CatalogImage(**dict(row)) for row in rows]


async def list_catalog_reviews(
    pool: asyncpg.Pool,
    business_id: str,
    limit: int = 3,
) -> list[CatalogReview]:
    rows = await pool.fetch(
        """
        SELECT r.rating AS score, r.body, r.created_at,
               u.first_name, u.last_name, u.username
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.business_id = $1::uuid AND r.status = 'published'
        ORDER BY r.created_at DESC
        LIMIT $2
        """,
        business_id,
        limit,
    )
    return [
        CatalogReview(
            score=int(row["score"]),
            body=row["body"],
            created_at=row["created_at"],
            name=display_name(row["first_name"], row["last_name"]),
            username=row["username"],
        )
        for row in rows
    ]


async def toggle_catalog_favorite(
    pool: asyncpg.Pool,
    user_id: str,
    business_id: str,
) -> bool:
    async with pool.acquire() as connection:
        async with connection.transaction():
            exists = await connection.fetchval(
                """
                SELECT 1 FROM favorites
                WHERE user_id = $1::uuid AND business_id = $2::uuid
                """,
                user_id,
                business_id,
            )
            if exists:
                await connection.execute(
                    """
                    DELETE FROM favorites
                    WHERE user_id = $1::uuid AND business_id = $2::uuid
                    """,
                    user_id,
                    business_id,
                )
                return False
            await connection.execute(
                """
                INSERT INTO favorites (user_id, business_id)
                VALUES ($1::uuid, $2::uuid)
                ON CONFLICT DO NOTHING
                """,
                user_id,
                business_id,
            )
            return True


async def upsert_catalog_review(
    pool: asyncpg.Pool,
    user_id: str,
    business_id: str,
    score: int,
    body: str | None = None,
) -> str | None:
    if score < 1 or score > 5:
        raise ValueError("score must be between 1 and 5")
    row = await pool.fetchrow(
        """
        INSERT INTO reviews (business_id, user_id, rating, body, status)
        VALUES ($1::uuid, $2::uuid, $3, $4, 'published')
        ON CONFLICT (business_id, user_id) DO UPDATE SET
          rating = excluded.rating,
          body = excluded.body,
          status = 'published',
          updated_at = now()
        RETURNING id::text AS id
        """,
        business_id,
        user_id,
        score,
        body,
    )
    return str(row["id"]) if row is not None else None
