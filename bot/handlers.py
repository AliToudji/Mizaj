"""Telegram update handlers for the button-only Mizaj bot."""

from __future__ import annotations

import logging
import traceback
from typing import Any

from telegram import LinkPreviewOptions, Message, Update
from telegram.constants import ChatType
from telegram.error import BadRequest, TelegramError
from telegram.ext import ContextTypes

from . import __version__, repository
from .config import Settings
from .formatting import (
    display_name,
    escape,
    format_average,
    format_date,
    format_datetime,
    truncate,
    username_text,
)
from .i18n import t
from .keyboards import (
    ACTIVE_ONLY_CALLBACKS,
    CALLBACK_ABOUT,
    CALLBACK_LANG_AR,
    CALLBACK_LANG_EN,
    CALLBACK_MAIN,
    CALLBACK_POSTS,
    CALLBACK_PROFILE,
    CALLBACK_RATINGS,
    CALLBACK_STATS,
    CALLBACK_WORKS,
    VALID_CALLBACKS,
    back_menu,
    main_menu,
    stats_menu,
)
from .models import (
    PostRecord,
    RatingRecord,
    UserPayload,
    UserRecord,
    UserStats,
    WorkRecord,
)
from .security import redact

logger = logging.getLogger(__name__)
NO_PREVIEW = LinkPreviewOptions(is_disabled=True)


def _pool(context: ContextTypes.DEFAULT_TYPE) -> Any:
    return context.application.bot_data["pool"]


def _is_private(update: Update) -> bool:
    chat = update.effective_chat
    return chat is not None and chat.type == ChatType.PRIVATE


async def _reply_private_only(update: Update) -> None:
    message = update.effective_message
    if message is not None:
        await message.reply_text(t("ar", "private_only"))


async def _upsert(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
) -> tuple[UserRecord, bool]:
    user = update.effective_user
    if user is None:
        raise RuntimeError("update has no effective user")
    return await repository.upsert_user(
        _pool(context),
        UserPayload.from_telegram_user(user),
    )


def _home_text(record: UserRecord, is_new: bool, lang: str) -> str:
    if is_new:
        text = t(lang, "welcome_new")
        if record.status == "pending":
            text += "\n\n" + t(lang, "pending")
        return text

    name = escape(display_name(record.first_name, record.last_name))
    status = t(lang, f"status_{record.status}")
    text = t(lang, "welcome_back", name=name, status=status)
    if record.status == "pending":
        text += "\n\n" + t(lang, "pending")
    return text


def _profile_text(record: UserRecord, lang: str) -> str:
    premium = t(lang, "premium_yes" if record.is_premium else "premium_no")
    lines = [
        t(lang, "profile_title"),
        "",
        f"{t(lang, 'label_name')}: {escape(display_name(record.first_name, record.last_name))}",
        f"{t(lang, 'label_username')}: {escape(username_text(record.username))}",
        f"{t(lang, 'label_telegram_id')}: <code>{record.telegram_id}</code>",
        f"{t(lang, 'label_status')}: {t(lang, f'status_{record.status}')}",
        f"{t(lang, 'label_role')}: {t(lang, f'role_{record.role}')}",
        f"{t(lang, 'label_language')}: {t(lang, f'language_{record.preferred_language}')}",
        f"{t(lang, 'label_premium')}: {premium}",
        f"{t(lang, 'label_joined')}: {format_date(record.created_at)}",
        f"{t(lang, 'label_last_seen')}: {format_datetime(record.last_seen_at)}",
    ]
    return "\n".join(lines)


def _stats_text(stats: UserStats, lang: str) -> str:
    lines = [
        t(lang, "stats_title"),
        "",
        f"{t(lang, 'stat_works')}: {stats.works_count:,}",
        f"{t(lang, 'stat_posts')}: {stats.posts_count:,}",
        f"{t(lang, 'stat_given')}: {stats.ratings_given:,}",
        f"{t(lang, 'stat_received')}: {stats.ratings_received:,}",
        f"{t(lang, 'stat_average')}: {format_average(stats.average_rating)}",
        f"{t(lang, 'stat_total_users')}: {stats.total_users:,}",
    ]
    return "\n".join(lines)


def _works_text(works: list[WorkRecord], total: int, lang: str) -> str:
    lines = [t(lang, "works_title", count=total), ""]
    if not works:
        lines.append(t(lang, "works_empty"))
        return "\n".join(lines)

    for work in works:
        lines.append(
            t(
                lang,
                "works_item",
                title=escape(truncate(work.title, 60)),
                status=t(lang, f"work_status_{work.status}"),
                date=format_date(work.created_at),
            )
        )
    if total > len(works):
        lines.extend(["", t(lang, "list_limited", shown=len(works), total=total)])
    return "\n".join(lines)


def _posts_text(posts: list[PostRecord], total: int, lang: str) -> str:
    lines = [t(lang, "posts_title", count=total), ""]
    if not posts:
        lines.append(t(lang, "posts_empty"))
        return "\n".join(lines)

    for post in posts:
        lines.append(
            t(
                lang,
                "posts_item",
                body=escape(truncate(post.body, 80)),
                status=t(lang, f"post_status_{post.status}"),
                date=format_date(post.created_at),
            )
        )
    if total > len(posts):
        lines.extend(["", t(lang, "list_limited", shown=len(posts), total=total)])
    return "\n".join(lines)


def _ratings_text(
    stats: UserStats,
    received: list[RatingRecord],
    given: list[RatingRecord],
    lang: str,
) -> str:
    lines = [
        t(lang, "ratings_title"),
        "",
        t(
            lang,
            "ratings_summary",
            given=stats.ratings_given,
            received=stats.ratings_received,
            average=format_average(stats.average_rating),
        ),
    ]

    if not received and not given:
        lines.extend(["", t(lang, "ratings_empty")])
        return "\n".join(lines)

    if received:
        lines.extend(["", t(lang, "ratings_received_title")])
        for rating in received:
            comment = ""
            if rating.comment:
                comment = t(
                    lang,
                    "rating_comment",
                    comment=escape(truncate(rating.comment, 80)),
                )
            lines.append(
                t(
                    lang,
                    "rating_received_item",
                    score=rating.score,
                    name=escape(rating.name),
                    date=format_date(rating.created_at),
                    comment=comment,
                )
            )
        if stats.ratings_received > len(received):
            lines.append(
                t(
                    lang,
                    "list_limited",
                    shown=len(received),
                    total=stats.ratings_received,
                )
            )

    if given:
        lines.extend(["", t(lang, "ratings_given_title")])
        for rating in given:
            lines.append(
                t(
                    lang,
                    "rating_given_item",
                    score=rating.score,
                    name=escape(rating.name),
                    date=format_date(rating.created_at),
                )
            )
        if stats.ratings_given > len(given):
            lines.append(
                t(
                    lang,
                    "list_limited",
                    shown=len(given),
                    total=stats.ratings_given,
                )
            )

    return "\n".join(lines)


def _about_text(lang: str, bot_username: str | None) -> str:
    return t(lang, "about_title") + "\n\n" + t(
        lang,
        "about_body",
        version=__version__,
        bot_username=escape(bot_username or "Mizaj_review_bot"),
    )


async def _safe_edit(
    query: Any,
    text: str,
    keyboard: Any,
) -> None:
    try:
        await query.edit_message_text(
            text,
            reply_markup=keyboard,
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
    except BadRequest as exc:
        if "message is not modified" in str(exc).lower():
            return
        message = query.message
        if isinstance(message, Message):
            await message.reply_text(
                text,
                reply_markup=keyboard,
                parse_mode="HTML",
                link_preview_options=NO_PREVIEW,
            )
        else:
            raise


async def start(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
) -> None:
    if not _is_private(update):
        await _reply_private_only(update)
        return

    message = update.effective_message
    if message is None:
        return

    record, is_new = await _upsert(update, context)
    lang = record.preferred_language
    if record.status == "banned":
        await message.reply_text(
            t(lang, "banned"),
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    await message.reply_text(
        _home_text(record, is_new, lang),
        reply_markup=main_menu(lang, record.status),
        parse_mode="HTML",
        link_preview_options=NO_PREVIEW,
    )


async def on_text(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
) -> None:
    if not _is_private(update):
        await _reply_private_only(update)
        return

    message = update.effective_message
    if message is None:
        return

    record, is_new = await _upsert(update, context)
    lang = record.preferred_language
    if record.status == "banned":
        await message.reply_text(
            t(lang, "banned"),
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    if is_new:
        await message.reply_text(
            _home_text(record, True, lang),
            reply_markup=main_menu(lang, record.status),
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    if record.status == "pending":
        await message.reply_text(
            t(lang, "pending"),
            reply_markup=main_menu(lang, "pending"),
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    await message.reply_text(
        t(lang, "buttons_only"),
        reply_markup=main_menu(lang, record.status),
        parse_mode="HTML",
        link_preview_options=NO_PREVIEW,
    )


async def on_unknown_command(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
) -> None:
    await on_text(update, context)


async def on_callback(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
) -> None:
    query = update.callback_query
    if query is None:
        return

    if not _is_private(update):
        await query.answer(t("ar", "private_only"), show_alert=True)
        return

    try:
        record, is_new = await _upsert(update, context)
    except Exception:
        await query.answer(t("ar", "error_generic"), show_alert=True)
        raise

    lang = record.preferred_language

    if record.status == "banned":
        await query.answer(t(lang, "banned_short"), show_alert=True)
        await _safe_edit(query, t(lang, "banned"), None)
        return

    data = query.data or ""
    if data not in VALID_CALLBACKS:
        await query.answer(t(lang, "unknown_callback"), show_alert=True)
        return

    if record.status == "pending" and data in ACTIVE_ONLY_CALLBACKS:
        await query.answer(t(lang, "pending_short"), show_alert=True)
        return

    await query.answer()

    if data == CALLBACK_MAIN:
        await _safe_edit(
            query,
            _home_text(record, is_new, lang),
            main_menu(lang, record.status),
        )
        return

    if data == CALLBACK_PROFILE:
        await _safe_edit(query, _profile_text(record, lang), back_menu(lang))
        return

    if data == CALLBACK_STATS:
        stats = await repository.get_stats(_pool(context), record.telegram_id)
        if stats is None:
            await _safe_edit(query, t(lang, "error_generic"), back_menu(lang))
            return
        await _safe_edit(query, _stats_text(stats, lang), stats_menu(lang))
        return

    if data == CALLBACK_WORKS:
        stats = await repository.get_stats(_pool(context), record.telegram_id)
        works = await repository.list_works(_pool(context), record.telegram_id)
        total = stats.works_count if stats is not None else len(works)
        await _safe_edit(query, _works_text(works, total, lang), back_menu(lang))
        return

    if data == CALLBACK_POSTS:
        stats = await repository.get_stats(_pool(context), record.telegram_id)
        posts = await repository.list_posts(_pool(context), record.telegram_id)
        total = stats.posts_count if stats is not None else len(posts)
        await _safe_edit(query, _posts_text(posts, total, lang), back_menu(lang))
        return

    if data == CALLBACK_RATINGS:
        stats = await repository.get_stats(_pool(context), record.telegram_id)
        if stats is None:
            await _safe_edit(query, t(lang, "error_generic"), back_menu(lang))
            return
        received = await repository.list_received_ratings(
            _pool(context),
            record.telegram_id,
        )
        given = await repository.list_given_ratings(
            _pool(context),
            record.telegram_id,
        )
        await _safe_edit(
            query,
            _ratings_text(stats, received, given, lang),
            back_menu(lang),
        )
        return

    if data == CALLBACK_ABOUT:
        await _safe_edit(
            query,
            _about_text(lang, context.bot.username),
            back_menu(lang),
        )
        return

    if data in (CALLBACK_LANG_AR, CALLBACK_LANG_EN):
        new_lang = "ar" if data == CALLBACK_LANG_AR else "en"
        updated = await repository.set_language(
            _pool(context),
            record.telegram_id,
            new_lang,
        )
        if updated is None:
            await _safe_edit(query, t(new_lang, "error_generic"), back_menu(new_lang))
            return
        text = (
            t(new_lang, "language_saved")
            + "\n\n"
            + _home_text(updated, False, new_lang)
        )
        await _safe_edit(query, text, main_menu(new_lang, updated.status))
        return


async def on_error(
    update: object,
    context: ContextTypes.DEFAULT_TYPE,
) -> None:
    settings = context.application.bot_data.get("settings")
    error = context.error
    if error is None:
        trace = "unknown error"
    else:
        trace = "".join(
            traceback.format_exception(type(error), error, error.__traceback__)
        )
    if isinstance(settings, Settings):
        trace = redact(trace, settings.bot_token, settings.database_url)
    logger.error("Unhandled error:\n%s", trace)

    if isinstance(update, Update) and update.callback_query is None:
        message = update.effective_message
        if message is not None:
            try:
                await message.reply_text(t("ar", "error_generic"))
            except TelegramError:
                pass
