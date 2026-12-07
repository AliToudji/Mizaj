from __future__ import annotations

import hashlib
import hmac
import json
import time
import unittest
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl, urlencode

from bot.initdata import InitDataError, validate_init_data

TOKEN = "123456789:TEST_TOKEN_FOR_UNIT_TESTS_ONLY"
USER = {
    "id": 42,
    "first_name": "Ali",
    "last_name": "T",
    "username": "ali",
    "language_code": "ar",
    "is_premium": True,
    "allows_write_to_pm": True,
}


def make_init_data(
    user: dict | None = None,
    auth_date: float | None = None,
    extra: dict | None = None,
    token: str = TOKEN,
) -> str:
    data = {
        "auth_date": str(int(auth_date if auth_date is not None else time.time())),
        "user": json.dumps(
            user or USER,
            ensure_ascii=False,
            separators=(",", ":"),
        ),
    }
    if extra:
        data.update(extra)
    check = "\n".join(f"{key}={data[key]}" for key in sorted(data))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    data["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(data)


class InitDataTests(unittest.TestCase):
    def test_valid_payload(self) -> None:
        init_data = make_init_data(extra={"query_id": "AAH"})
        parsed = validate_init_data(init_data, TOKEN)
        self.assertEqual(parsed.user.id, 42)
        self.assertEqual(parsed.user.first_name, "Ali")
        self.assertEqual(parsed.user.username, "ali")
        self.assertEqual(parsed.user.language_code, "ar")
        self.assertTrue(parsed.user.is_premium)
        self.assertTrue(parsed.user.allows_write_to_pm)
        self.assertEqual(parsed.query_id, "AAH")

    def test_unicode_name(self) -> None:
        user = dict(USER, first_name="علي", last_name="تودجي")
        parsed = validate_init_data(make_init_data(user=user), TOKEN)
        self.assertEqual(parsed.user.first_name, "علي")
        self.assertEqual(parsed.user.last_name, "تودجي")

    def test_tampered_payload_is_rejected(self) -> None:
        pairs = parse_qsl(make_init_data(), keep_blank_values=True)
        tampered = []
        for key, value in pairs:
            if key == "user":
                user = json.loads(value)
                user["id"] = 999
                value = json.dumps(user, separators=(",", ":"))
            tampered.append((key, value))
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(urlencode(tampered), TOKEN)
        self.assertEqual(str(ctx.exception), "bad_hash")

    def test_wrong_token_is_rejected(self) -> None:
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data(), "987654321:WRONG")
        self.assertEqual(str(ctx.exception), "bad_hash")

    def test_expired_payload_is_rejected(self) -> None:
        old = time.time() - 2 * 86400
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data(auth_date=old), TOKEN)
        self.assertEqual(str(ctx.exception), "auth_date_expired")

    def test_future_payload_is_rejected(self) -> None:
        future = time.time() + 600
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data(auth_date=future), TOKEN)
        self.assertEqual(str(ctx.exception), "auth_date_in_future")

    def test_missing_hash_is_rejected(self) -> None:
        pairs = [
            (key, value)
            for key, value in parse_qsl(make_init_data(), keep_blank_values=True)
            if key != "hash"
        ]
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(urlencode(pairs), TOKEN)
        self.assertEqual(str(ctx.exception), "missing_hash")

    def test_duplicate_field_is_rejected(self) -> None:
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data() + "&auth_date=1", TOKEN)
        self.assertEqual(str(ctx.exception), "duplicate_field")

    def test_bad_user_json_is_rejected(self) -> None:
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data(extra={"user": "not-json"}), TOKEN)
        self.assertEqual(str(ctx.exception), "bad_user_json")

    def test_bad_user_id_is_rejected(self) -> None:
        user = dict(USER, id=0)
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data(user=user), TOKEN)
        self.assertEqual(str(ctx.exception), "bad_user_id")

    def test_string_booleans_are_not_trusted(self) -> None:
        user = dict(USER, is_premium="true", allows_write_to_pm="yes")
        parsed = validate_init_data(make_init_data(user=user), TOKEN)
        self.assertFalse(parsed.user.is_premium)
        self.assertFalse(parsed.user.allows_write_to_pm)

    def test_empty_payload_is_rejected(self) -> None:
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data("", TOKEN)
        self.assertEqual(str(ctx.exception), "empty_init_data")

    def test_invalid_max_age_is_rejected(self) -> None:
        with self.assertRaises(InitDataError) as ctx:
            validate_init_data(make_init_data(), TOKEN, max_age_seconds=0)
        self.assertEqual(str(ctx.exception), "invalid_max_age")

    def test_now_override_is_used(self) -> None:
        auth = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)
        init_data = make_init_data(auth_date=auth.timestamp())
        parsed = validate_init_data(
            init_data,
            TOKEN,
            now=auth + timedelta(minutes=5),
        )
        self.assertEqual(parsed.auth_date, auth)


if __name__ == "__main__":
    unittest.main()
