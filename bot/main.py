"""Application wiring and process entrypoint."""

from __future__ import annotations

import logging
import traceback

from telegram import Update
from telegram.error import TelegramError
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    MessageHandler,
    filters,
)

from . import __version__, repository
from .config import Settings, load_settings
from .db import create_catalog_pool, create_pool, migrate
from .handlers import (
    on_callback,
    on_error,
    on_location,
    on_text,
    on_unknown_command,
    start,
)
from .security import redact

logger = logging.getLogger(__name__)

DESCRIPTION_AR = (
    "مزاج — دليل اجتماعي للأعمال والخدمات داخل تلغرام. "
    "استخدم الأزرار للتنقل بين حسابك وإحصائياتك وتقييماتك."
)
SHORT_AR = "دليل اجتماعي للأعمال والخدمات داخل تلغرام."

DESCRIPTION_EN = (
    "Mizaj — a social directory for businesses and services inside Telegram. "
    "Use the buttons to navigate your account, stats, and ratings."
)
SHORT_EN = "A social directory for businesses and services inside Telegram."


def setup_logging(settings: Settings) -> None:
    logging.basicConfig(
        level=getattr(logging, settings.log_level, logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    # HTTP client logs can include request URLs, and Telegram URLs contain the
    # bot token. Keep them out of the journal entirely.
    for noisy in ("httpx", "httpcore", "aiohttp.access"):
        logging.getLogger(noisy).setLevel(logging.WARNING)


async def _configure_bot(app: Application) -> None:
    bot = app.bot
    try:
        await bot.set_my_commands([])
        await bot.set_my_description(DESCRIPTION_AR)
        await bot.set_my_short_description(SHORT_AR)
        await bot.set_my_description(DESCRIPTION_EN, language_code="en")
        await bot.set_my_short_description(SHORT_EN, language_code="en")
    except TelegramError as exc:
        logger.warning("Could not update bot profile: %s", type(exc).__name__)


async def post_init(app: Application) -> None:
    settings: Settings = app.bot_data["settings"]
    try:
        pool = await create_pool(settings)
        applied = await migrate(pool)
        app.bot_data["pool"] = pool
        catalog_pool = await create_catalog_pool(settings)
        if catalog_pool is not None:
            app.bot_data["catalog_pool"] = catalog_pool
        total_users = await repository.count_users(pool)
        logger.info(
            "Database ready (migrations applied=%s, users=%s, catalog=%s)",
            applied,
            total_users,
            "on" if catalog_pool is not None else "off",
        )

        if settings.webapp_enabled:
            from .api import start_api

            runner = await start_api(settings, pool)
            app.bot_data["api_runner"] = runner
            logger.info(
                "Web API listening on %s:%s",
                settings.webapp_host,
                settings.webapp_port,
            )

        await _configure_bot(app)
        logger.info("Bot @%s is running", app.bot.username)
    except Exception:
        logger.error(
            "Startup failed:\n%s",
            redact(
                traceback.format_exc(),
                settings.bot_token,
                settings.database_url,
            ),
        )
        raise RuntimeError("startup failed; check logs") from None


async def post_shutdown(app: Application) -> None:
    runner = app.bot_data.get("api_runner")
    if runner is not None:
        await runner.cleanup()
    catalog_pool = app.bot_data.get("catalog_pool")
    if catalog_pool is not None:
        await catalog_pool.close()
    pool = app.bot_data.get("pool")
    if pool is not None:
        await pool.close()
    logger.info("Bot stopped")


def build_application(settings: Settings) -> Application:
    app = (
        Application.builder()
        .token(settings.bot_token)
        .post_init(post_init)
        .post_shutdown(post_shutdown)
        .build()
    )
    app.bot_data["settings"] = settings

    app.add_handler(CommandHandler("start", start))
    app.add_handler(CallbackQueryHandler(on_callback))
    # Shared locations (and venues, which carry a location too) power the
    # nearby-places search; plain text keeps going to ``on_text``.
    app.add_handler(MessageHandler(filters.LOCATION | filters.VENUE, on_location))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, on_text))
    app.add_handler(MessageHandler(filters.COMMAND, on_unknown_command))
    app.add_error_handler(on_error)
    return app


def run() -> None:
    try:
        settings = load_settings()
    except RuntimeError as exc:
        logging.basicConfig(level=logging.ERROR)
        logging.error("Configuration error: %s", exc)
        raise SystemExit(1) from None

    setup_logging(settings)
    logger.info(
        "Starting Mizaj bot (env=%s, version=%s)",
        settings.app_env,
        __version__,
    )
    app = build_application(settings)
    app.run_polling(
        allowed_updates=Update.ALL_TYPES,
        drop_pending_updates=False,
    )


if __name__ == "__main__":
    run()
