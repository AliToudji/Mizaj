from __future__ import annotations

import unittest
from datetime import datetime, timezone

from bot.formatting import (
    display_name,
    escape,
    format_average,
    format_date,
    format_datetime,
    truncate,
    username_text,
)


class FormattingTests(unittest.TestCase):
    def test_escape_html(self) -> None:
        self.assertEqual(escape("<b>&"), "&lt;b&gt;&amp;")
        self.assertEqual(escape(None), "")

    def test_truncate_collapses_whitespace(self) -> None:
        self.assertEqual(truncate("hello\n\nworld"), "hello world")
        self.assertTrue(truncate("x" * 100, 10).endswith("…"))

    def test_format_average(self) -> None:
        self.assertEqual(format_average(0), "— / 5")
        self.assertEqual(format_average(None), "— / 5")
        self.assertEqual(format_average(4.5), "4.50 / 5 ★★★★★")
        self.assertEqual(format_average(3.33), "3.33 / 5 ★★★☆☆")

    def test_display_name(self) -> None:
        self.assertEqual(display_name("Ali", "T"), "Ali T")
        self.assertEqual(display_name("Ali", None), "Ali")
        self.assertEqual(display_name(None, None), "—")

    def test_username_text(self) -> None:
        self.assertEqual(username_text("ali"), "@ali")
        self.assertEqual(username_text(None), "—")

    def test_dates_are_utc(self) -> None:
        value = datetime(2026, 12, 8, 23, 30, tzinfo=timezone.utc)
        self.assertEqual(format_date(value), "2026-12-08")
        self.assertEqual(format_datetime(value), "2026-12-08 23:30 UTC")


if __name__ == "__main__":
    unittest.main()
