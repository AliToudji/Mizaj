"""Typed payloads and read models used across the bot."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass(frozen=True, slots=True)
class UserPayload:
    """Telegram user data normalized for the repository layer."""

    telegram_id: int
    first_name: str
    username: str | None = None
    last_name: str | None = None
    language_code: str | None = None
    is_premium: bool = False
    is_bot: bool = False
    allows_write_to_pm: bool | None = None
    photo_url: str | None = None
    last_init_data_at: datetime | None = None

    @classmethod
    def from_telegram_user(cls, user: Any) -> "UserPayload":
        return cls(
            telegram_id=int(user.id),
            first_name=(user.first_name or "").strip() or "Telegram user",
            username=(user.username or None),
            last_name=(user.last_name or None),
            language_code=(user.language_code or None),
            is_premium=bool(getattr(user, "is_premium", False)),
            is_bot=bool(getattr(user, "is_bot", False)),
            allows_write_to_pm=None,
            photo_url=None,
            last_init_data_at=None,
        )

    @classmethod
    def from_init_data(cls, data: Any) -> "UserPayload":
        user = data.user
        return cls(
            telegram_id=int(user.id),
            first_name=(user.first_name or "").strip() or "Telegram user",
            username=user.username or None,
            last_name=user.last_name or None,
            language_code=user.language_code or None,
            is_premium=bool(user.is_premium),
            is_bot=False,
            allows_write_to_pm=bool(user.allows_write_to_pm),
            photo_url=user.photo_url or None,
            last_init_data_at=data.auth_date,
        )


@dataclass(frozen=True, slots=True)
class UserRecord:
    id: int
    telegram_id: int
    username: str | None
    first_name: str
    last_name: str | None
    language_code: str | None
    is_premium: bool
    is_bot: bool
    allows_write_to_pm: bool
    photo_url: str | None
    preferred_language: str
    status: str
    role: str
    last_init_data_at: datetime | None
    created_at: datetime
    updated_at: datetime
    last_seen_at: datetime


@dataclass(frozen=True, slots=True)
class UserStats:
    works_count: int
    posts_count: int
    ratings_given: int
    ratings_received: int
    average_rating: float
    total_users: int


@dataclass(frozen=True, slots=True)
class WorkRecord:
    id: int
    title: str
    status: str
    created_at: datetime


@dataclass(frozen=True, slots=True)
class PostRecord:
    id: int
    body: str
    status: str
    created_at: datetime


@dataclass(frozen=True, slots=True)
class RatingRecord:
    score: int
    comment: str | None
    created_at: datetime
    name: str
    username: str | None


@dataclass(frozen=True, slots=True)
class CatalogBusiness:
    id: str
    name: str
    slug: str
    kind: str
    category: str
    city: str | None
    address: str | None
    description: str | None
    contacts: dict[str, str]
    opening_hours: str | None
    rating: float
    review_count: int
    source: str
    source_url: str | None
    attribution: str | None
    cover_image_url: str | None
    cover_image_attribution: str | None
    is_favorite: bool
    # Geo fields are optional so existing constructions keep working.
    latitude: float | None = None
    longitude: float | None = None
    distance_m: float | None = None


@dataclass(frozen=True, slots=True)
class CatalogReview:
    score: int
    body: str | None
    created_at: datetime
    name: str
    username: str | None


@dataclass(frozen=True, slots=True)
class CatalogImage:
    url: str
    caption: str | None
    attribution: str | None
    license: str | None


@dataclass(frozen=True, slots=True)
class CatalogStats:
    businesses: int
    reviews: int
    people: int
