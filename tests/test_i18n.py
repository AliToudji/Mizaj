from __future__ import annotations

import unittest

from bot.i18n import TEXTS, resolve_language, t


class I18nTests(unittest.TestCase):
    def test_resolve_language(self) -> None:
        self.assertEqual(resolve_language("ar-EG"), "ar")
        self.assertEqual(resolve_language("en-US"), "en")
        self.assertEqual(resolve_language("fr"), "ar")
        self.assertEqual(resolve_language(None), "ar")

    def test_translation_fallback(self) -> None:
        self.assertIn("حسابي", t("ar", "menu_profile"))
        self.assertIn("My account", t("en", "menu_profile"))
        self.assertEqual(t("en", "does_not_exist"), "does_not_exist")

    def test_format_placeholders(self) -> None:
        text = t("ar", "welcome_back", name="علي", status="✅ نشط")
        self.assertIn("علي", text)
        self.assertIn("✅ نشط", text)

    def test_both_languages_have_the_same_keys(self) -> None:
        self.assertEqual(set(TEXTS["ar"]), set(TEXTS["en"]))


if __name__ == "__main__":
    unittest.main()
