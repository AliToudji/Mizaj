"""Optional local HTTP API for the future Telegram Mini App.

The API is disabled by default. When enabled it listens on localhost only;
a Cloudflare Tunnel route can be added later without exposing the bot token.
"""

from __future__ import annotations

import logging

import asyncpg
from aiohttp import ContentTypeError, web

from . import repository
from .config import Settings
from .initdata import InitDataError, validate_init_data
from .models import UserPayload

logger = logging.getLogger(__name__)

MAX_INIT_DATA_BYTES = 8192


def _error(status: int, code: str) -> web.Response:
    return web.json_response({"ok": False, "error": code}, status=status)


@web.middleware
async def _cors(request: web.Request, handler):
    settings: Settings = request.app["settings"]
    origin = request.headers.get("Origin")
    if request.method == "OPTIONS":
        response: web.StreamResponse = web.Response(status=204)
    else:
        response = await handler(request)

    if settings.webapp_origin and origin == settings.webapp_origin:
        response.headers["Access-Control-Allow-Origin"] = settings.webapp_origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Max-Age"] = "600"

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


async def _health(request: web.Request) -> web.Response:
    pool: asyncpg.Pool = request.app["pool"]
    try:
        await pool.fetchval("SELECT 1")
    except Exception:
        return web.json_response({"ok": False, "db": False}, status=503)
    return web.json_response({"ok": True, "db": True})


async def _session(request: web.Request) -> web.Response:
    settings: Settings = request.app["settings"]
    pool: asyncpg.Pool = request.app["pool"]

    try:
        body = await request.json()
    except (ValueError, ContentTypeError):
        return _error(400, "invalid_json")
    if not isinstance(body, dict):
        return _error(400, "invalid_json")

    init_data = body.get("init_data")
    if not isinstance(init_data, str) or not init_data.strip():
        return _error(400, "missing_init_data")
    if len(init_data.encode("utf-8")) > MAX_INIT_DATA_BYTES:
        return _error(413, "init_data_too_large")

    try:
        data = validate_init_data(
            init_data,
            settings.bot_token,
            max_age_seconds=settings.init_data_max_age,
        )
    except InitDataError as exc:
        # Error codes are fixed strings; initData itself is never logged.
        logger.warning("Rejected WebApp initData: %s", exc)
        return _error(401, "invalid_init_data")

    record, is_new = await repository.upsert_user(
        pool,
        UserPayload.from_init_data(data),
    )
    if record.status == "banned":
        return _error(403, "account_banned")

    stats = await repository.get_stats(pool, record.telegram_id)
    if stats is None:
        return _error(500, "stats_unavailable")

    return web.json_response(
        {
            "ok": True,
            "is_new": is_new,
            "user": {
                "telegram_id": record.telegram_id,
                "first_name": record.first_name,
                "last_name": record.last_name,
                "username": record.username,
                "language_code": record.language_code,
                "preferred_language": record.preferred_language,
                "status": record.status,
                "role": record.role,
                "is_premium": record.is_premium,
                "created_at": record.created_at.isoformat(),
            },
            "stats": {
                "works": stats.works_count,
                "posts": stats.posts_count,
                "ratings_given": stats.ratings_given,
                "ratings_received": stats.ratings_received,
                "average_rating": stats.average_rating,
                "total_users": stats.total_users,
            },
        }
    )


async def start_api(settings: Settings, pool: asyncpg.Pool) -> web.AppRunner:
    """Start the API on the configured local address and return its runner."""

    app = web.Application(middlewares=[_cors])
    app["settings"] = settings
    app["pool"] = pool
    app.router.add_get("/healthz", _health)
    app.router.add_post("/api/session", _session)

    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    site = web.TCPSite(runner, settings.webapp_host, settings.webapp_port)
    await site.start()
    return runner
