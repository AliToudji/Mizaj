"""Inline keyboards used by the button-only interface."""

from __future__ import annotations

from telegram import InlineKeyboardButton, InlineKeyboardMarkup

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
}

ACTIVE_ONLY_CALLBACKS = {
    CALLBACK_STATS,
    CALLBACK_WORKS,
    CALLBACK_POSTS,
    CALLBACK_RATINGS,
}


def main_menu(lang: str, status: str = "active") -> InlineKeyboardMarkup | None:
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

    if status == "pending":
        return InlineKeyboardMarkup(
            [
                [
                    InlineKeyboardButton(
                        t(lang, "menu_profile"),
                        callback_data=CALLBACK_PROFILE,
                    ),
                    language_button,
                ],
                [about_button],
            ]
        )

    return InlineKeyboardMarkup(
        [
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
            [language_button, about_button],
        ]
    )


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
