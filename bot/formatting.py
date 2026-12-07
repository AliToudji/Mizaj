"""Presentation helpers shared by handlers and tests."""

from __future__ import annotations

import html
import math
from datetime import datetime, timezone


def escape(value: str | None) -> str:
    """Escape user-controlled text for Telegram's HTML parse mode."""

    return html.escape(value or "", quote=False)


def truncate(value: str | None, limit: int = 80) -> str:
    """Collapse whitespace and shorten long user content."""

    text = " ".join((value or "").split())
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 1)].rstrip() + "…"


def format_date(value: datetime) -> str:
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d")


def format_datetime(value: datetime) -> str:
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def format_average(value: float | None) -> str:
    """Format an average rating out of five, with a compact star bar."""

    if not value:
        return "— / 5"
    rating = max(0.0, min(5.0, float(value)))
    full = int(math.floor(rating + 0.5))
    stars = "★" * full + "☆" * (5 - full)
    return f"{rating:.2f} / 5 {stars}"


def display_name(first_name: str | None, last_name: str | None) -> str:
    parts = [part.strip() for part in (first_name, last_name) if part and part.strip()]
    return " ".join(parts) or "—"


def username_text(username: str | None) -> str:
    return f"@{username}" if username else "—"
