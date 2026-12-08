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
    CALLBACK_CATALOG,
    CALLBACK_CATALOG_BACK,
    CALLBACK_CATALOG_CATS,
    CALLBACK_CATALOG_CITIES,
    CALLBACK_CATALOG_FAVS,
    CALLBACK_CATALOG_NEW,
    CALLBACK_CATALOG_SEARCH,
    CALLBACK_CATALOG_TOP,
    CALLBACK_LANG_AR,
    CALLBACK_LANG_EN,
    CALLBACK_MAIN,
    CALLBACK_POSTS,
    CALLBACK_PROFILE,
    CALLBACK_RATINGS,
    CALLBACK_STATS,
    CALLBACK_WORKS,
    CATALOG_PREFIX,
    VALID_CALLBACKS,
    back_menu,
    catalog_business,
    catalog_categories,
    catalog_cities,
    catalog_list,
    catalog_menu,
    catalog_nav_back,
    catalog_reviews,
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


def _catalog_pool(context: ContextTypes.DEFAULT_TYPE) -> Any:
    return context.application.bot_data.get("catalog_pool")


def _catalog_enabled(context: ContextTypes.DEFAULT_TYPE) -> bool:
    return _catalog_pool(context) is not None


def _menu(
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
    status: str,
) -> Any:
    return main_menu(
        lang,
        status,
        catalog_enabled=_catalog_enabled(context),
    )


def _webapp_url(context: ContextTypes.DEFAULT_TYPE) -> str | None:
    settings = context.application.bot_data.get("settings")
    if isinstance(settings, Settings):
        return settings.webapp_origin
    return None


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


CATALOG_PAGE_SIZE = 6


async def _catalog_user_id(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
) -> str | None:
    pool = _catalog_pool(context)
    if pool is None:
        return None
    cached = context.user_data.get("catalog_user_id")
    if isinstance(cached, str) and cached:
        return cached
    user = update.effective_user
    if user is None:
        return None
    user_id = await repository.ensure_catalog_user(
        pool,
        UserPayload.from_telegram_user(user),
    )
    context.user_data["catalog_user_id"] = user_id
    return user_id


def _catalog_home_text(stats: Any, lang: str) -> str:
    return "\n".join(
        [
            t(lang, "catalog_title"),
            escape(t(lang, "catalog_subtitle")),
            "",
            t(
                lang,
                "catalog_stats",
                businesses=f"{stats.businesses:,}",
                reviews=f"{stats.reviews:,}",
                people=f"{stats.people:,}",
            ),
        ]
    )


def _catalog_business_text(business: Any, lang: str) -> str:
    city = business.city or "—"
    lines = [
        t(lang, "catalog_business_title", name=escape(business.name)),
        t(
            lang,
            "catalog_business_meta",
            category=escape(business.category),
            city=escape(city),
        ),
        "",
    ]
    if business.rating:
        lines.append(
            t(
                lang,
                "catalog_business_rating",
                rating=f"{business.rating:.2f}",
                count=business.review_count,
            )
        )
    else:
        lines.append(
            t(
                lang,
                "catalog_business_rating",
                rating="—",
                count=business.review_count,
            )
        )
    if business.address:
        lines.append(
            t(lang, "catalog_business_address", address=escape(business.address))
        )
    phone = business.contacts.get("phone")
    if phone:
        lines.append(t(lang, "catalog_business_phone", phone=escape(phone)))
    if business.opening_hours:
        lines.append(
            t(
                lang,
                "catalog_business_hours",
                hours=escape(truncate(business.opening_hours, 80)),
            )
        )
    description = truncate(business.description, 260)
    if description:
        lines.extend(["", escape(description)])

    source = {
        "osm": "OpenStreetMap (ODbL 1.0)",
        "wikimedia": "Wikimedia Commons",
    }.get(business.source, business.source)
    lines.extend(["", t(lang, "catalog_business_source", source=escape(source))])
    if business.attribution:
        lines.append(
            t(
                lang,
                "catalog_business_attribution",
                attribution=escape(truncate(business.attribution, 140)),
            )
        )
    return "\n".join(lines)


def _catalog_reviews_text(business: Any, reviews: list[Any], lang: str) -> str:
    lines = [t(lang, "catalog_reviews_title", name=escape(business.name)), ""]
    if not reviews:
        lines.append(t(lang, "catalog_reviews_empty"))
        return "\n".join(lines)
    for review in reviews:
        body = ""
        if review.body:
            body = t(
                lang,
                "catalog_review_body",
                body=escape(truncate(review.body, 120)),
            )
        lines.append(
            t(
                lang,
                "catalog_review_item",
                score=review.score,
                name=escape(review.name),
                date=format_date(review.created_at),
                body=body,
            )
        )
    return "\n".join(lines)


async def _load_catalog(
    context: ContextTypes.DEFAULT_TYPE,
    user_id: str,
    lang: str,
    state: dict[str, Any],
) -> tuple[list[Any], int, int, int, str]:
    pool = _catalog_pool(context)
    if pool is None:
        return [], 0, 1, 1, t(lang, "catalog_title")

    mode = state.get("mode", "top")
    page = max(1, int(state.get("page", 1)))
    offset = (page - 1) * CATALOG_PAGE_SIZE

    if mode == "search":
        term = str(state.get("term", "")).strip()
        items, total = await repository.search_catalog(
            pool,
            user_id,
            term,
            limit=CATALOG_PAGE_SIZE,
            offset=offset,
        )
        title = t(lang, "catalog_search")
    elif mode == "category":
        category = str(state.get("category", ""))
        items, total = await repository.list_catalog(
            pool,
            user_id,
            category=category,
            sort="rating",
            limit=CATALOG_PAGE_SIZE,
            offset=offset,
        )
        title = category
    elif mode == "city":
        city = str(state.get("city", ""))
        items, total = await repository.list_catalog(
            pool,
            user_id,
            city=city,
            sort="rating",
            limit=CATALOG_PAGE_SIZE,
            offset=offset,
        )
        title = city
    elif mode == "favorites":
        items, total = await repository.list_catalog(
            pool,
            user_id,
            favorites_only=True,
            sort="rating",
            limit=CATALOG_PAGE_SIZE,
            offset=offset,
        )
        title = t(lang, "catalog_favorites")
    elif mode == "new":
        items, total = await repository.list_catalog(
            pool,
            user_id,
            sort="newest",
            limit=CATALOG_PAGE_SIZE,
            offset=offset,
        )
        title = t(lang, "catalog_new")
    else:
        items, total = await repository.list_catalog(
            pool,
            user_id,
            sort="rating",
            limit=CATALOG_PAGE_SIZE,
            offset=offset,
        )
        title = t(lang, "catalog_top")

    pages = max(1, (total + CATALOG_PAGE_SIZE - 1) // CATALOG_PAGE_SIZE)
    if page > pages:
        page = pages
        state["page"] = page
        offset = (page - 1) * CATALOG_PAGE_SIZE
        if mode == "search":
            items, total = await repository.search_catalog(
                pool,
                user_id,
                str(state.get("term", "")),
                limit=CATALOG_PAGE_SIZE,
                offset=offset,
            )
        else:
            items, total = await repository.list_catalog(
                pool,
                user_id,
                category=state.get("category") if mode == "category" else None,
                city=state.get("city") if mode == "city" else None,
                sort="newest" if mode == "new" else "rating",
                favorites_only=mode == "favorites",
                limit=CATALOG_PAGE_SIZE,
                offset=offset,
            )
        pages = max(1, (total + CATALOG_PAGE_SIZE - 1) // CATALOG_PAGE_SIZE)
    return items, total, page, pages, title


async def _catalog_list_payload(
    context: ContextTypes.DEFAULT_TYPE,
    user_id: str,
    lang: str,
    state: dict[str, Any],
) -> tuple[str, Any]:
    items, total, page, pages, title = await _load_catalog(
        context,
        user_id,
        lang,
        state,
    )
    text = t(lang, "catalog_list_title", title=escape(title), total=total)
    if not items:
        text += "\n\n" + t(lang, "catalog_empty")
    keyboard = catalog_list(
        lang,
        items,
        page=page,
        pages=pages,
        back_callback=CALLBACK_CATALOG,
    )
    return text, keyboard


async def _replace(
    query: Any,
    text: str,
    keyboard: Any,
    *,
    photo_url: str | None = None,
) -> None:
    message = query.message
    if not isinstance(message, Message):
        return
    sent = False
    if photo_url:
        try:
            await message.reply_photo(
                photo=photo_url,
                caption=text,
                parse_mode="HTML",
                reply_markup=keyboard,
            )
            sent = True
        except TelegramError:
            sent = False
    if not sent:
        await message.reply_text(
            text,
            reply_markup=keyboard,
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
    try:
        await message.delete()
    except TelegramError:
        pass


async def _show_catalog_home(
    query: Any,
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
) -> None:
    pool = _catalog_pool(context)
    if pool is None:
        await _safe_edit(
            query,
            t(lang, "catalog_disabled"),
            back_menu(lang),
        )
        return
    stats = await repository.get_catalog_stats(pool)
    await _replace(
        query,
        _catalog_home_text(stats, lang),
        catalog_menu(
            lang,
            businesses=stats.businesses,
            reviews=stats.reviews,
            people=stats.people,
            webapp_url=_webapp_url(context),
        ),
    )


async def _show_catalog_list(
    query: Any,
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
    user_id: str,
    state: dict[str, Any],
) -> None:
    context.user_data["catalog_state"] = state
    text, keyboard = await _catalog_list_payload(context, user_id, lang, state)
    await _replace(query, text, keyboard)


async def _show_catalog_business(
    query: Any,
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
    user_id: str,
    business_id: str,
) -> None:
    pool = _catalog_pool(context)
    if pool is None:
        return
    business = await repository.get_catalog_business(pool, user_id, business_id)
    if business is None:
        await _replace(query, t(lang, "catalog_empty"), catalog_nav_back(lang))
        return
    await _replace(
        query,
        _catalog_business_text(business, lang),
        catalog_business(
            lang,
            business,
            webapp_url=_webapp_url(context),
            back_callback="cat:list",
        ),
        photo_url=business.cover_image_url,
    )


async def _show_catalog_reviews(
    query: Any,
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
    user_id: str,
    business_id: str,
) -> None:
    pool = _catalog_pool(context)
    if pool is None:
        return
    business = await repository.get_catalog_business(pool, user_id, business_id)
    if business is None:
        await _replace(query, t(lang, "catalog_empty"), catalog_nav_back(lang))
        return
    reviews = await repository.list_catalog_reviews(pool, business_id)
    await _replace(
        query,
        _catalog_reviews_text(business, reviews, lang),
        catalog_reviews(lang, business_id),
    )


async def _handle_catalog_callback(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
    lang: str,
    data: str,
) -> None:
    query = update.callback_query
    if query is None:
        return

    if not _catalog_enabled(context):
        await query.answer(t(lang, "catalog_disabled"), show_alert=True)
        await _safe_edit(query, t(lang, "catalog_disabled"), back_menu(lang))
        return

    user_id = await _catalog_user_id(update, context, lang)
    if user_id is None:
        await query.answer(t(lang, "catalog_error"), show_alert=True)
        return

    if data in (CALLBACK_CATALOG, CALLBACK_CATALOG_BACK):
        await query.answer()
        await _show_catalog_home(query, context, lang)
        return

    if data in (CALLBACK_CATALOG_TOP, CALLBACK_CATALOG_NEW, CALLBACK_CATALOG_FAVS):
        mode = {
            CALLBACK_CATALOG_TOP: "top",
            CALLBACK_CATALOG_NEW: "new",
            CALLBACK_CATALOG_FAVS: "favorites",
        }[data]
        await query.answer()
        await _show_catalog_list(
            query,
            context,
            lang,
            user_id,
            {"mode": mode, "page": 1},
        )
        return

    if data == CALLBACK_CATALOG_CATS:
        categories = await repository.list_catalog_categories(_catalog_pool(context))
        context.user_data["catalog_categories"] = categories
        await query.answer()
        await _replace(
            query,
            t(lang, "catalog_categories_title"),
            catalog_categories(lang, categories),
        )
        return

    if data == CALLBACK_CATALOG_CITIES:
        cities = await repository.list_catalog_cities(_catalog_pool(context))
        context.user_data["catalog_cities"] = cities
        await query.answer()
        await _replace(
            query,
            t(lang, "catalog_cities_title"),
            catalog_cities(lang, cities),
        )
        return

    if data == CALLBACK_CATALOG_SEARCH:
        context.user_data["catalog_search"] = True
        await query.answer()
        await _replace(
            query,
            t(lang, "catalog_search_prompt"),
            catalog_nav_back(lang),
        )
        return

    if data.startswith("cat:c:"):
        try:
            index = int(data.rsplit(":", 1)[1])
        except ValueError:
            index = -1
        categories = context.user_data.get("catalog_categories") or []
        if 0 <= index < len(categories):
            category = categories[index][0]
            await query.answer()
            await _show_catalog_list(
                query,
                context,
                lang,
                user_id,
                {"mode": "category", "category": category, "page": 1},
            )
            return
        await query.answer(t(lang, "unknown_callback"), show_alert=True)
        return

    if data.startswith("cat:t:"):
        try:
            index = int(data.rsplit(":", 1)[1])
        except ValueError:
            index = -1
        cities = context.user_data.get("catalog_cities") or []
        if 0 <= index < len(cities):
            city = cities[index][0]
            await query.answer()
            await _show_catalog_list(
                query,
                context,
                lang,
                user_id,
                {"mode": "city", "city": city, "page": 1},
            )
            return
        await query.answer(t(lang, "unknown_callback"), show_alert=True)
        return

    if data.startswith("cat:page:"):
        state = context.user_data.get("catalog_state") or {"mode": "top", "page": 1}
        try:
            state["page"] = max(1, int(data.rsplit(":", 1)[1]))
        except ValueError:
            state["page"] = 1
        await query.answer()
        await _show_catalog_list(query, context, lang, user_id, state)
        return

    if data == "cat:list":
        state = context.user_data.get("catalog_state")
        if not isinstance(state, dict):
            await query.answer()
            await _show_catalog_home(query, context, lang)
            return
        await query.answer()
        await _show_catalog_list(query, context, lang, user_id, state)
        return

    if data.startswith("cat:b:"):
        business_id = data[len("cat:b:") :]
        await query.answer()
        await _show_catalog_business(query, context, lang, user_id, business_id)
        return

    if data.startswith("cat:rv:"):
        business_id = data[len("cat:rv:") :]
        await query.answer()
        await _show_catalog_reviews(query, context, lang, user_id, business_id)
        return

    if data.startswith("cat:r:"):
        payload = data[len("cat:r:") :]
        try:
            business_id, raw_score = payload.rsplit(":", 1)
            score = int(raw_score)
        except ValueError:
            await query.answer(t(lang, "unknown_callback"), show_alert=True)
            return
        saved = await repository.upsert_catalog_review(
            _catalog_pool(context),
            user_id,
            business_id,
            score,
        )
        if saved is None:
            await query.answer(t(lang, "catalog_rating_failed"), show_alert=True)
            return
        await query.answer(
            t(lang, "catalog_rating_saved", score=score),
            show_alert=True,
        )
        await _show_catalog_business(query, context, lang, user_id, business_id)
        return

    if data.startswith("cat:f:"):
        business_id = data[len("cat:f:") :]
        favorite = await repository.toggle_catalog_favorite(
            _catalog_pool(context),
            user_id,
            business_id,
        )
        await query.answer(
            t(lang, "catalog_favorited" if favorite else "catalog_unfavorited")
        )
        await _show_catalog_business(query, context, lang, user_id, business_id)
        return

    await query.answer(t(lang, "unknown_callback"), show_alert=True)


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
        reply_markup=_menu(context, lang, record.status),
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

    if context.user_data.pop("catalog_search", False):
        if not _catalog_enabled(context):
            await message.reply_text(
                t(lang, "catalog_disabled"),
                reply_markup=_menu(context, lang, record.status),
                parse_mode="HTML",
                link_preview_options=NO_PREVIEW,
            )
            return
        term = (message.text or "").strip()
        user_id = await _catalog_user_id(update, context, lang)
        if not term or user_id is None:
            await message.reply_text(
                t(lang, "catalog_search_prompt"),
                reply_markup=catalog_nav_back(lang),
                parse_mode="HTML",
                link_preview_options=NO_PREVIEW,
            )
            return
        state = {"mode": "search", "term": term, "page": 1}
        context.user_data["catalog_state"] = state
        text, keyboard = await _catalog_list_payload(context, user_id, lang, state)
        await message.reply_text(
            text,
            reply_markup=keyboard,
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    if is_new:
        await message.reply_text(
            _home_text(record, True, lang),
            reply_markup=_menu(context, lang, record.status),
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    if record.status == "pending":
        await message.reply_text(
            t(lang, "pending"),
            reply_markup=_menu(context, lang, "pending"),
            parse_mode="HTML",
            link_preview_options=NO_PREVIEW,
        )
        return

    await message.reply_text(
        t(lang, "buttons_only"),
        reply_markup=_menu(context, lang, record.status),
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
    if data.startswith(CATALOG_PREFIX):
        try:
            await _handle_catalog_callback(update, context, lang, data)
        except Exception:
            logger.exception("Catalog callback failed")
            try:
                await query.answer(t(lang, "catalog_error"), show_alert=True)
            except TelegramError:
                pass
        return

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
            _menu(context, lang, record.status),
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
        await _safe_edit(query, text, _menu(context, new_lang, updated.status))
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
