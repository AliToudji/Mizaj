from __future__ import annotations

import unittest

from bot.security import redact

TOKEN = "123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"


class SecurityTests(unittest.TestCase):
    def test_redacts_exact_token(self) -> None:
        text = f"request failed for {TOKEN}"
        cleaned = redact(text, TOKEN)
        self.assertNotIn(TOKEN, cleaned)
        self.assertIn("<redacted>", cleaned)

    def test_redacts_bot_url_token(self) -> None:
        text = "https://api.telegram.org/bot123456789:ABCdef/getMe"
        cleaned = redact(text)
        self.assertNotIn("ABCdef", cleaned)
        self.assertIn("bot<redacted>", cleaned)

    def test_redacts_postgres_url(self) -> None:
        text = "could not connect to postgresql://mizaj:secret@127.0.0.1:5432/mizaj"
        cleaned = redact(text)
        self.assertNotIn("secret", cleaned)
        self.assertIn("postgresql://<redacted>", cleaned)


if __name__ == "__main__":
    unittest.main()
