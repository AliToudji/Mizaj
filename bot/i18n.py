"""Arabic-first interface strings with an English fallback."""

from __future__ import annotations

DEFAULT_LANGUAGE = "ar"
SUPPORTED_LANGUAGES = ("ar", "en")


def resolve_language(code: str | None) -> str:
    """Pick the initial interface language from Telegram's language code."""

    normalized = (code or "").strip().lower()
    if normalized.startswith("en"):
        return "en"
    return "ar"


def t(lang: str, key: str, **kwargs: object) -> str:
    """Translate ``key`` and format placeholders.

    Missing English keys fall back to Arabic so a partial translation can
    never show a raw key to a user.
    """

    language = lang if lang in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE
    text = TEXTS[language].get(key) or TEXTS[DEFAULT_LANGUAGE].get(key) or key
    if kwargs:
        return text.format(**kwargs)
    return text


TEXTS: dict[str, dict[str, str]] = {
    "ar": {
        "welcome_new": (
            "👋 أهلًا بك في <b>مزاج</b>!\n\n"
            "مزاج دليل اجتماعي للأعمال والخدمات داخل تلغرام.\n"
            "تم تجهيز حسابك تلقائيًا من بيانات تلغرام.\n\n"
            "استخدم الأزرار أدناه للتنقل — لا حاجة لكتابة أي أوامر."
        ),
        "welcome_back": (
            "👋 أهلًا بعودتك، <b>{name}</b>!\n"
            "حالة حسابك: {status}\n\n"
            "اختر ما تريد من الأزرار أدناه."
        ),
        "menu_profile": "👤 حسابي",
        "menu_stats": "📊 إحصائياتي",
        "menu_works": "🏪 أعمالي",
        "menu_posts": "📝 مشاركاتي",
        "menu_ratings": "⭐ تقييماتي",
        "menu_language": "🌐 English",
        "menu_about": "ℹ️ حول",
        "btn_back": "🔙 رجوع",
        "btn_refresh": "🔄 تحديث",
        "profile_title": "👤 <b>حسابك</b>",
        "label_name": "الاسم",
        "label_username": "المعرف",
        "label_telegram_id": "المعرّف الرقمي",
        "label_status": "الحالة",
        "label_language": "اللغة",
        "label_role": "الصفة",
        "label_joined": "تاريخ الانضمام",
        "label_last_seen": "آخر نشاط",
        "label_premium": "بريميوم",
        "status_active": "✅ نشط",
        "status_pending": "⏳ معلق",
        "status_banned": "🚫 محظور",
        "role_user": "عضو",
        "role_admin": "مشرف",
        "language_ar": "العربية",
        "language_en": "English",
        "premium_yes": "⭐ نعم",
        "premium_no": "—",
        "stats_title": "📊 <b>إحصائياتك</b>",
        "stat_works": "🏪 الأعمال",
        "stat_posts": "📝 المشاركات",
        "stat_given": "⭐ التقييمات المقدمة",
        "stat_received": "🌟 التقييمات المستلمة",
        "stat_average": "📈 متوسط التقييم",
        "stat_total_users": "👥 مستخدمو التطبيق",
        "works_title": "🏪 <b>أعمالك</b> ({count})",
        "works_empty": (
            "لا توجد أعمال بعد.\n"
            "ستتمكن من إضافة نشاطك التجاري من هنا في تحديث قادم."
        ),
        "works_item": "• <b>{title}</b> — {status}\n  {date}",
        "posts_title": "📝 <b>مشاركاتك</b> ({count})",
        "posts_empty": (
            "لا توجد مشاركات بعد.\n"
            "ستتمكن من نشر تحديثاتك من هنا في تحديث قادم."
        ),
        "posts_item": "• {body}\n  {status} · {date}",
        "ratings_title": "⭐ <b>تقييماتك</b>",
        "ratings_summary": "المقدمة: {given} · المستلمة: {received}\nالمتوسط: {average}",
        "ratings_received_title": "<b>آخر التقييمات المستلمة</b>",
        "ratings_given_title": "<b>آخر التقييمات المقدمة</b>",
        "ratings_empty": (
            "لا توجد تقييمات بعد.\n"
            "عند تقييم الأعمال ستظهر هنا."
        ),
        "rating_received_item": "• {score}/5 — {name} · {date}{comment}",
        "rating_given_item": "• {score}/5 — {name} · {date}",
        "rating_comment": "\n  «{comment}»",
        "list_limited": "يتم عرض آخر {shown} من أصل {total}.",
        "about_title": "ℹ️ <b>عن مزاج</b>",
        "about_body": (
            "مزاج دليل اجتماعي للأعمال والخدمات داخل تلغرام. "
            "نساعد أصحاب الأعمال على الوصول إلى عملائهم، "
            "ونساعد المستخدمين على اكتشاف الخدمات وتقييمها.\n\n"
            "الإصدار: {version}\n"
            "البوت: @{bot_username}\n"
            "المستودع: https://github.com/AliToudji/Mizaj"
        ),
        "language_saved": "🌐 تم تغيير لغة الواجهة إلى العربية.",
        "banned": (
            "🚫 <b>حسابك محظور</b>\n\n"
            "لا يمكنك استخدام البوت حاليًا. "
            "تواصل مع إدارة مزاج إذا كنت تعتقد أن هذا خطأ."
        ),
        "banned_short": "حسابك محظور.",
        "pending": (
            "⏳ <b>حسابك قيد المراجعة</b>\n\n"
            "سيتم تفعيل الحساب بعد المراجعة. "
            "يمكنك الاطلاع على حسابك أو تغيير اللغة."
        ),
        "pending_short": "حسابك قيد المراجعة.",
        "buttons_only": "🔘 استخدم الأزرار للتنقل.\n\nلا يعتمد البوت على أوامر نصية.",
        "private_only": (
            "هذا البوت يعمل في المحادثات الخاصة فقط. "
            "افتح محادثة مباشرة مع البوت."
        ),
        "error_generic": "حدث خطأ غير متوقع. حاول مرة أخرى بعد قليل.",
        "unknown_callback": "هذا الخيار غير متاح.",
        "work_status_draft": "مسودة",
        "work_status_published": "منشور",
        "work_status_archived": "مؤرشف",
        "post_status_draft": "مسودة",
        "post_status_published": "منشور",
        "post_status_hidden": "مخفي",
    },
    "en": {
        "welcome_new": (
            "👋 Welcome to <b>Mizaj</b>!\n\n"
            "Mizaj is a social directory for businesses and services inside Telegram.\n"
            "Your account has been created automatically from Telegram data.\n\n"
            "Use the buttons below to navigate — no text commands needed."
        ),
        "welcome_back": (
            "👋 Welcome back, <b>{name}</b>!\n"
            "Account status: {status}\n\n"
            "Choose an option below."
        ),
        "menu_profile": "👤 My account",
        "menu_stats": "📊 My stats",
        "menu_works": "🏪 My works",
        "menu_posts": "📝 My posts",
        "menu_ratings": "⭐ My ratings",
        "menu_language": "🌐 العربية",
        "menu_about": "ℹ️ About",
        "btn_back": "🔙 Back",
        "btn_refresh": "🔄 Refresh",
        "profile_title": "👤 <b>Your account</b>",
        "label_name": "Name",
        "label_username": "Username",
        "label_telegram_id": "Telegram ID",
        "label_status": "Status",
        "label_language": "Language",
        "label_role": "Role",
        "label_joined": "Joined",
        "label_last_seen": "Last seen",
        "label_premium": "Premium",
        "status_active": "✅ Active",
        "status_pending": "⏳ Pending",
        "status_banned": "🚫 Banned",
        "role_user": "Member",
        "role_admin": "Admin",
        "language_ar": "العربية",
        "language_en": "English",
        "premium_yes": "⭐ Yes",
        "premium_no": "—",
        "stats_title": "📊 <b>Your stats</b>",
        "stat_works": "🏪 Works",
        "stat_posts": "📝 Posts",
        "stat_given": "⭐ Ratings given",
        "stat_received": "🌟 Ratings received",
        "stat_average": "📈 Average rating",
        "stat_total_users": "👥 App users",
        "works_title": "🏪 <b>Your works</b> ({count})",
        "works_empty": (
            "No works yet.\n"
            "You will be able to add your business here in an upcoming update."
        ),
        "works_item": "• <b>{title}</b> — {status}\n  {date}",
        "posts_title": "📝 <b>Your posts</b> ({count})",
        "posts_empty": (
            "No posts yet.\n"
            "You will be able to publish updates here in an upcoming update."
        ),
        "posts_item": "• {body}\n  {status} · {date}",
        "ratings_title": "⭐ <b>Your ratings</b>",
        "ratings_summary": "Given: {given} · Received: {received}\nAverage: {average}",
        "ratings_received_title": "<b>Latest received ratings</b>",
        "ratings_given_title": "<b>Latest given ratings</b>",
        "ratings_empty": (
            "No ratings yet.\n"
            "They will appear here once you rate businesses."
        ),
        "rating_received_item": "• {score}/5 — {name} · {date}{comment}",
        "rating_given_item": "• {score}/5 — {name} · {date}",
        "rating_comment": "\n  “{comment}”",
        "list_limited": "Showing the latest {shown} of {total}.",
        "about_title": "ℹ️ <b>About Mizaj</b>",
        "about_body": (
            "Mizaj is a social directory for businesses and services inside Telegram. "
            "We help business owners reach their customers and help users discover and rate services.\n\n"
            "Version: {version}\n"
            "Bot: @{bot_username}\n"
            "Repository: https://github.com/AliToudji/Mizaj"
        ),
        "language_saved": "🌐 Interface language changed to English.",
        "banned": (
            "🚫 <b>Your account is banned</b>\n\n"
            "You cannot use the bot right now. "
            "Contact Mizaj support if you believe this is a mistake."
        ),
        "banned_short": "Your account is banned.",
        "pending": (
            "⏳ <b>Your account is pending review</b>\n\n"
            "It will be activated after review. "
            "You can view your account or change the language."
        ),
        "pending_short": "Your account is pending review.",
        "buttons_only": "🔘 Use the buttons to navigate.\n\nThis bot does not rely on text commands.",
        "private_only": (
            "This bot works in private chats only. "
            "Open a direct chat with the bot."
        ),
        "error_generic": "Something went wrong. Please try again shortly.",
        "unknown_callback": "This option is not available.",
        "work_status_draft": "Draft",
        "work_status_published": "Published",
        "work_status_archived": "Archived",
        "post_status_draft": "Draft",
        "post_status_published": "Published",
        "post_status_hidden": "Hidden",
    },
}
