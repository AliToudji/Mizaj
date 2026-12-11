"""Inline keyboards used by the button-only interface."""

from __future__ import annotations

from urllib.parse import quote

from telegram import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    ReplyKeyboardMarkup,
    WebAppInfo,
)

from .geo import format_distance
from .i18n import t

CALLBACK_MAIN = "menu:main"
CALLBACK_PROFILE = "menu:profile"
CALLBACK_STATS = "menu:stats"
CALLBACK_WORKS = "menu:works"
CALLBACK_POSTS = "menu:posts"
CALLBACK_RATINGS = "menu:ratings"
CALLBACK_ABOUT = "menu:about"
CALLBACK_LANG_AR = "lang:ar"
CALLBACK_LANG_EN = "lang:en"
CALLBACK_CATALOG = "cat:home"
CALLBACK_CATALOG_TOP = "cat:top"
CALLBACK_CATALOG_NEW = "cat:new"
CALLBACK_CATALOG_CATS = "cat:cats"
CALLBACK_CATALOG_CITIES = "cat:cities"
CALLBACK_CATALOG_SEARCH = "cat:search"
CALLBACK_CATALOG_FAVS = "cat:favs"
CALLBACK_CATALOG_NEAR = "cat:near"
CALLBACK_CATALOG_BACK = "cat:back"

CATALOG_PREFIX = "cat:"
NEARBY_PREFIX = "cat:near"

# The Mini App map page lives on the production origin. It is only used as a
# fallback when WEBAPP_ORIGIN is not configured for the running bot.
DEFAULT_WEBAPP_ORIGIN = "https://mizaj.asynctric.cc.cd"

VALID_CALLBACKS = {
    CALLBACK_MAIN,
    CALLBACK_PROFILE,
    CALLBACK_STATS,
    CALLBACK_WORKS,
    CALLBACK_POSTS,
    CALLBACK_RATINGS,
    CALLBACK_ABOUT,
    CALLBACK_LANG_AR,
    CALLBACK_LANG_EN,
    CALLBACK_CATALOG,
    CALLBACK_CATALOG_TOP,
    CALLBACK_CATALOG_NEW,
    CALLBACK_CATALOG_CATS,
    CALLBACK_CATALOG_CITIES,
    CALLBACK_CATALOG_SEARCH,
    CALLBACK_CATALOG_FAVS,
    CALLBACK_CATALOG_NEAR,
    CALLBACK_CATALOG_BACK,
}

# ``cat:near`` is deliberately absent: browsing the directory (including the
# nearby list) stays available to ``pending`` accounts, exactly like the rest
# of the catalog callbacks.
ACTIVE_ONLY_CALLBACKS = {
    CALLBACK_STATS,
    CALLBACK_WORKS,
    CALLBACK_POSTS,
    CALLBACK_RATINGS,
}


def nearby_callback(page: int | None = None) -> str:
    """Build the nearby-list callback id for a page (1-based)."""

    if page is None or page <= 1:
        return CALLBACK_CATALOG_NEAR
    return f"{NEARBY_PREFIX}:{page}"


def is_nearby_callback(data: str) -> bool:
    """True for ``cat:near`` and any ``cat:near:<page>`` payload."""

    return data == CALLBACK_CATALOG_NEAR or data.startswith(NEARBY_PREFIX + ":")


def main_menu(
    lang: str,
    status: str = "active",
    *,
    catalog_enabled: bool = False,
) -> InlineKeyboardMarkup | None:
    """Build the home keyboard for the current account status."""

    if status == "banned":
        return None

    language_callback = CALLBACK_LANG_EN if lang == "ar" else CALLBACK_LANG_AR
    language_button = InlineKeyboardButton(
        t(lang, "menu_language"),
        callback_data=language_callback,
    )
    about_button = InlineKeyboardButton(
        t(lang, "menu_about"),
        callback_data=CALLBACK_ABOUT,
    )
    catalog_button = (
        InlineKeyboardButton(
            t(lang, "menu_catalog"),
            callback_data=CALLBACK_CATALOG,
        )
        if catalog_enabled
        else None
    )

    if status == "pending":
        rows = [
            [
                InlineKeyboardButton(
                    t(lang, "menu_profile"),
                    callback_data=CALLBACK_PROFILE,
                ),
                language_button,
            ],
        ]
        if catalog_button is not None:
            rows.append([catalog_button])
        rows.append([about_button])
        return InlineKeyboardMarkup(rows)

    rows = [
        [
            InlineKeyboardButton(
                t(lang, "menu_profile"),
                callback_data=CALLBACK_PROFILE,
            ),
            InlineKeyboardButton(
                t(lang, "menu_stats"),
                callback_data=CALLBACK_STATS,
            ),
        ],
        [
            InlineKeyboardButton(
                t(lang, "menu_works"),
                callback_data=CALLBACK_WORKS,
            ),
            InlineKeyboardButton(
                t(lang, "menu_posts"),
                callback_data=CALLBACK_POSTS,
            ),
        ],
        [
            InlineKeyboardButton(
                t(lang, "menu_ratings"),
                callback_data=CALLBACK_RATINGS,
            ),
        ],
    ]
    if catalog_button is not None:
        rows.append([catalog_button])
    rows.append([language_button, about_button])
    return InlineKeyboardMarkup(rows)


def back_menu(lang: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    t(lang, "btn_back"),
                    callback_data=CALLBACK_MAIN,
                )
            ]
        ]
    )


def stats_menu(lang: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    t(lang, "btn_refresh"),
                    callback_data=CALLBACK_STATS,
                )
            ],
            [
                InlineKeyboardButton(
                    t(lang, "btn_back"),
                    callback_data=CALLBACK_MAIN,
                )
            ],
        ]
    )


def _short(value: str, limit: int = 42) -> str:
    text = " ".join(value.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def catalog_menu(
    lang: str,
    *,
    businesses: int,
    reviews: int,
    people: int,
    webapp_url: str | None = None,
) -> InlineKeyboardMarkup:
    rows = [
        [
            InlineKeyboardButton(
                t(lang, "catalog_top"),
                callback_data=CALLBACK_CATALOG_TOP,
            ),
            InlineKeyboardButton(
                t(lang, "catalog_new"),
                callback_data=CALLBACK_CATALOG_NEW,
            ),
        ],
        [
            InlineKeyboardButton(
                t(lang, "catalog_near"),
                callback_data=CALLBACK_CATALOG_NEAR,
            ),
        ],
        [
            InlineKeyboardButton(
                t(lang, "catalog_categories"),
                callback_data=CALLBACK_CATALOG_CATS,
            ),
            InlineKeyboardButton(
                t(lang, "catalog_cities"),
                callback_data=CALLBACK_CATALOG_CITIES,
            ),
        ],
        [
            InlineKeyboardButton(
                t(lang, "catalog_search"),
                callback_data=CALLBACK_CATALOG_SEARCH,
            ),
            InlineKeyboardButton(
                t(lang, "catalog_favorites"),
                callback_data=CALLBACK_CATALOG_FAVS,
            ),
        ],
    ]
    if webapp_url:
        rows.append(
            [
                InlineKeyboardButton(
                    t(lang, "catalog_add"),
                    web_app=WebAppInfo(url=webapp_url.rstrip("/") + "/add"),
                )
            ]
        )
    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "btn_back"),
                callback_data=CALLBACK_MAIN,
            )
        ]
    )
    return InlineKeyboardMarkup(rows)


def catalog_nav_back(
    lang: str,
    callback_data: str = CALLBACK_CATALOG,
) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    t(lang, "btn_back"),
                    callback_data=callback_data,
                )
            ]
        ]
    )


def catalog_categories(
    lang: str,
    categories: list[tuple[str, int]],
) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    for index, (name, count) in enumerate(categories):
        rows.append(
            [
                InlineKeyboardButton(
                    f"{_short(name)} ({count})",
                    callback_data=f"cat:c:{index}",
                )
            ]
        )
    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "btn_back"),
                callback_data=CALLBACK_CATALOG,
            )
        ]
    )
    return InlineKeyboardMarkup(rows)


def catalog_cities(
    lang: str,
    cities: list[tuple[str, int]],
) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    for index, (name, count) in enumerate(cities):
        rows.append(
            [
                InlineKeyboardButton(
                    f"{_short(name)} ({count})",
                    callback_data=f"cat:t:{index}",
                )
            ]
        )
    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "btn_back"),
                callback_data=CALLBACK_CATALOG,
            )
        ]
    )
    return InlineKeyboardMarkup(rows)


def catalog_list(
    lang: str,
    businesses: list,
    *,
    page: int,
    pages: int,
    back_callback: str = CALLBACK_CATALOG,
) -> InlineKeyboardMarkup:
    rows: list[list[InlineKeyboardButton]] = []
    for business in businesses:
        rating = f"{business.rating:.1f}★" if business.rating else "—"
        rows.append(
            [
                InlineKeyboardButton(
                    f"{_short(business.name, 34)} · {rating}",
                    callback_data=f"cat:b:{business.id}",
                )
            ]
        )

    if pages > 1:
        nav: list[InlineKeyboardButton] = []
        if page > 1:
            nav.append(
                InlineKeyboardButton(
                    t(lang, "catalog_prev"),
                    callback_data=f"cat:page:{page - 1}",
                )
            )
        if page < pages:
            nav.append(
                InlineKeyboardButton(
                    t(lang, "catalog_next"),
                    callback_data=f"cat:page:{page + 1}",
                )
            )
        if nav:
            rows.append(nav)

    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "btn_back"),
                callback_data=back_callback,
            )
        ]
    )
    return InlineKeyboardMarkup(rows)


def nearby_request_keyboard(lang: str) -> ReplyKeyboardMarkup:
    """Reply keyboard asking the user to share a location.

    Reply keyboards replace the user's bottom keyboard, so handlers must send a
    ``ReplyKeyboardRemove`` once the location (or a cancel) arrives.
    """

    return ReplyKeyboardMarkup(
        [
            [KeyboardButton(t(lang, "catalog_near_share"), request_location=True)],
            [KeyboardButton(t(lang, "catalog_near_cancel"))],
        ],
        resize_keyboard=True,
        one_time_keyboard=True,
        is_persistent=False,
        input_field_placeholder=t(lang, "catalog_near_share"),
    )


def nearby_cancel_texts() -> set[str]:
    """Every localised label of the reply keyboard's cancel button."""

    return {t("ar", "catalog_near_cancel"), t("en", "catalog_near_cancel")}


def catalog_nearby(
    lang: str,
    businesses: list,
    *,
    page: int = 1,
    pages: int = 1,
    back_callback: str = CALLBACK_CATALOG,
) -> InlineKeyboardMarkup:
    """Inline list of nearby places, each labelled with its distance."""

    rows: list[list[InlineKeyboardButton]] = []
    for business in businesses:
        distance = format_distance(getattr(business, "distance_m", None), lang)
        rows.append(
            [
                InlineKeyboardButton(
                    f"{_short(business.name, 30)} · {distance}",
                    callback_data=f"cat:b:{business.id}",
                )
            ]
        )

    nav: list[InlineKeyboardButton] = []
    if pages > 1 and page > 1:
        nav.append(
            InlineKeyboardButton(
                t(lang, "catalog_prev"),
                callback_data=nearby_callback(page - 1),
            )
        )
    if pages > 1 and page < pages:
        nav.append(
            InlineKeyboardButton(
                t(lang, "catalog_next"),
                callback_data=nearby_callback(page + 1),
            )
        )
    if nav:
        rows.append(nav)

    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "catalog_near_refresh"),
                callback_data=CALLBACK_CATALOG_NEAR,
            )
        ]
    )
    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "btn_back"),
                callback_data=back_callback,
            )
        ]
    )
    return InlineKeyboardMarkup(rows)


def map_url(business, webapp_url: str | None = None) -> str | None:
    """Mini App map link for a business, or None without coordinates."""

    latitude = getattr(business, "latitude", None)
    longitude = getattr(business, "longitude", None)
    if latitude is None or longitude is None:
        return None
    slug = getattr(business, "slug", None)
    if not slug:
        return None
    base = (webapp_url or DEFAULT_WEBAPP_ORIGIN).rstrip("/")
    return f"{base}/map?focus={quote(str(slug), safe='')}"


def catalog_business(
    lang: str,
    business,
    *,
    webapp_url: str | None = None,
    back_callback: str = CALLBACK_CATALOG,
) -> InlineKeyboardMarkup:
    rating_row = [
        InlineKeyboardButton(
            str(score),
            callback_data=f"cat:r:{business.id}:{score}",
        )
        for score in range(1, 6)
    ]
    favorite_text = (
        t(lang, "catalog_unfavorite")
        if business.is_favorite
        else t(lang, "catalog_favorite")
    )
    rows = [
        rating_row,
        [
            InlineKeyboardButton(
                favorite_text,
                callback_data=f"cat:f:{business.id}",
            ),
            InlineKeyboardButton(
                t(lang, "catalog_reviews_button"),
                callback_data=f"cat:rv:{business.id}",
            ),
        ],
    ]
    if webapp_url:
        rows.append(
            [
                InlineKeyboardButton(
                    t(lang, "catalog_open_app"),
                    web_app=WebAppInfo(
                        url=webapp_url.rstrip("/") + f"/business/{business.slug}"
                    ),
                )
            ]
        )
    map_link = map_url(business, webapp_url)
    if map_link:
        rows.append(
            [
                InlineKeyboardButton(
                    t(lang, "catalog_map"),
                    url=map_link,
                )
            ]
        )
    rows.append(
        [
            InlineKeyboardButton(
                t(lang, "btn_back"),
                callback_data=back_callback,
            )
        ]
    )
    return InlineKeyboardMarkup(rows)


def catalog_reviews(
    lang: str,
    business_id: str,
    *,
    back_callback: str = CALLBACK_CATALOG,
) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton(
                    t(lang, "catalog_back_business"),
                    callback_data=f"cat:b:{business_id}",
                )
            ],
            [
                InlineKeyboardButton(
                    t(lang, "btn_back"),
                    callback_data=back_callback,
                )
            ],
        ]
    )
