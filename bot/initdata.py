"""Validation of Telegram WebApp ``initData``.

The algorithm follows Telegram's documented procedure:

1. Parse the query string and remove ``hash``.
2. Build a newline-separated ``key=value`` string from the remaining fields,
   sorted alphabetically by key.
3. Derive a secret key with HMAC-SHA256 using ``WebAppData`` as the key and
   the bot token as the message.
4. Compare the HMAC-SHA256 of the data-check string with ``hash`` in constant
   time.

Only the server ever sees the bot token, so a valid signature proves that
Telegram produced the payload for this bot.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from types import MappingProxyType
from typing import Mapping
from urllib.parse import parse_qsl

MAX_INIT_DATA_BYTES = 8192
_HASH_RE = re.compile(r"^[0-9a-fA-F]{64}$")


class InitDataError(ValueError):
    """Raised when initData is missing, malformed, expired, or forged."""


@dataclass(frozen=True, slots=True)
class TelegramWebAppUser:
    id: int
    first_name: str
    last_name: str | None = None
    username: str | None = None
    language_code: str | None = None
    is_premium: bool = False
    allows_write_to_pm: bool = False
    photo_url: str | None = None


@dataclass(frozen=True, slots=True)
class InitData:
    user: TelegramWebAppUser
    auth_date: datetime
    query_id: str | None
    raw: Mapping[str, str]


def _clean_optional(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def validate_init_data(
    init_data: str,
    bot_token: str,
    *,
    max_age_seconds: int = 86400,
    now: datetime | None = None,
) -> InitData:
    """Validate and parse Telegram WebApp initData.

    Raises:
        InitDataError: with a fixed, non-sensitive error code.
    """

    if not isinstance(init_data, str) or not init_data.strip():
        raise InitDataError("empty_init_data")
    if len(init_data.encode("utf-8")) > MAX_INIT_DATA_BYTES:
        raise InitDataError("init_data_too_large")
    if not bot_token:
        raise InitDataError("missing_bot_token")
    if max_age_seconds <= 0:
        raise InitDataError("invalid_max_age")

    pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=False)
    data: dict[str, str] = {}
    for key, value in pairs:
        if key in data:
            raise InitDataError("duplicate_field")
        data[key] = value

    received_hash = data.pop("hash", None)
    if not received_hash or not _HASH_RE.fullmatch(received_hash):
        raise InitDataError("missing_hash")

    data_check_string = "\n".join(f"{key}={data[key]}" for key in sorted(data))
    secret_key = hmac.new(
        b"WebAppData",
        bot_token.encode("utf-8"),
        hashlib.sha256,
    ).digest()
    calculated_hash = hmac.new(
        secret_key,
        data_check_string.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(calculated_hash, received_hash.lower()):
        raise InitDataError("bad_hash")

    auth_date_raw = data.get("auth_date", "")
    if not auth_date_raw.isascii() or not auth_date_raw.isdigit():
        raise InitDataError("bad_auth_date")
    auth_date = datetime.fromtimestamp(int(auth_date_raw), tz=timezone.utc)
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    if auth_date > current + timedelta(seconds=60):
        raise InitDataError("auth_date_in_future")
    if current - auth_date > timedelta(seconds=max_age_seconds):
        raise InitDataError("auth_date_expired")

    user_raw = data.get("user")
    if not user_raw:
        raise InitDataError("missing_user")
    try:
        user_json = json.loads(user_raw)
    except json.JSONDecodeError as exc:
        raise InitDataError("bad_user_json") from exc
    if not isinstance(user_json, dict):
        raise InitDataError("bad_user_json")

    user_id = user_json.get("id")
    if isinstance(user_id, bool) or not isinstance(user_id, int) or user_id <= 0:
        raise InitDataError("bad_user_id")

    first_name = _clean_optional(user_json.get("first_name"))
    if not first_name or len(first_name) > 128:
        raise InitDataError("bad_first_name")

    last_name = _clean_optional(user_json.get("last_name"))
    username = _clean_optional(user_json.get("username"))
    language_code = _clean_optional(user_json.get("language_code"))
    photo_url = _clean_optional(user_json.get("photo_url"))
    if last_name and len(last_name) > 128:
        raise InitDataError("bad_last_name")
    if username and len(username) > 64:
        raise InitDataError("bad_username")
    if language_code and len(language_code) > 16:
        raise InitDataError("bad_language_code")
    if photo_url and len(photo_url) > 2048:
        raise InitDataError("bad_photo_url")

    user = TelegramWebAppUser(
        id=user_id,
        first_name=first_name,
        last_name=last_name,
        username=username,
        language_code=language_code,
        is_premium=user_json.get("is_premium") is True,
        allows_write_to_pm=user_json.get("allows_write_to_pm") is True,
        photo_url=photo_url,
    )
    return InitData(
        user=user,
        auth_date=auth_date,
        query_id=_clean_optional(data.get("query_id")),
        raw=MappingProxyType(dict(data)),
    )
