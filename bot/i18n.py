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
        "menu_catalog": "🔎 دليل مزاج",
        "catalog_title": "🔎 <b>دليل مزاج — أدرار</b>",
        "catalog_subtitle": "بيانات مفتوحة من OpenStreetMap وويكيميديا كومنز.",
        "catalog_stats": "النشاطات: {businesses} · التقييمات: {reviews} · المستخدمون: {people}",
        "catalog_top": "⭐ الأعلى تقييمًا",
        "catalog_new": "🆕 الأحدث",
        "catalog_categories": "📂 الأقسام",
        "catalog_cities": "🏙 المدن",
        "catalog_search": "🔍 بحث",
        "catalog_favorites": "❤️ المفضلة",
        "catalog_add": "➕ أضف نشاطًا",
        "catalog_search_prompt": (
            "🔍 اكتب اسم النشاط أو التصنيف أو المدينة.\n\n"
            "مثال: صيدلية، أدرار، مقهى."
        ),
        "catalog_search_empty": "لا توجد نتائج مطابقة.",
        "catalog_search_results": "🔍 <b>نتائج البحث</b> ({total})",
        "catalog_categories_title": "📂 <b>الأقسام</b>",
        "catalog_cities_title": "🏙 <b>المدن</b>",
        "catalog_list_title": "🏪 <b>{title}</b> ({total})",
        "catalog_empty": "لا توجد أنشطة منشورة هنا بعد.",
        "catalog_prev": "⬅️ السابق",
        "catalog_next": "التالي ➡️",
        "catalog_business_title": "🏪 <b>{name}</b>",
        "catalog_business_meta": "{category} · {city}",
        "catalog_business_rating": "⭐ التقييم: {rating} ({count} مراجعة)",
        "catalog_business_address": "📍 {address}",
        "catalog_business_phone": "📞 {phone}",
        "catalog_business_hours": "🕒 {hours}",
        "catalog_business_source": "📚 المصدر: {source}",
        "catalog_business_attribution": "© {attribution}",
        "catalog_favorite": "❤️ أضف للمفضلة",
        "catalog_unfavorite": "💔 إزالة من المفضلة",
        "catalog_favorited": "أُضيف إلى المفضلة.",
        "catalog_unfavorited": "أُزيل من المفضلة.",
        "catalog_reviews_button": "💬 المراجعات",
        "catalog_reviews_title": "💬 <b>مراجعات {name}</b>",
        "catalog_reviews_empty": "لا توجد مراجعات بعد. كن أول من يقيّم.",
        "catalog_review_item": "• {score}/5 — {name} · {date}{body}",
        "catalog_review_body": "\n  «{body}»",
        "catalog_back_business": "🔙 إلى النشاط",
        "catalog_rating_saved": "تم حفظ تقييمك: {score}/5.",
        "catalog_rating_failed": "تعذّر حفظ التقييم. حاول لاحقًا.",
        "catalog_open_app": "📱 افتح في التطبيق",
        "catalog_kind_store": "متجر",
        "catalog_kind_place": "مكان",
        "catalog_kind_service": "خدمة",
        "catalog_error": "تعذّر تحميل الكتالوج. حاول لاحقًا.",
        "catalog_disabled": "الكتالوج غير متاح حاليًا.",
        "catalog_near": "📍 الأماكن القريبة",
        "catalog_near_title": "📍 <b>الأماكن القريبة</b> ({total})",
        "catalog_near_item": "• <b>{name}</b> — {distance} · ⭐ {rating} ({count})",
        "catalog_near_prompt": (
            "📍 <b>الأماكن القريبة</b>\n\n"
            "اضغط زر «مشاركة موقعي» أدناه ليصلني موقعك، "
            "وسأعرض لك أقرب النشاطات في أدرار."
        ),
        "catalog_near_share": "📍 مشاركة موقعي",
        "catalog_near_cancel": "✖️ إلغاء",
        "catalog_near_received": "📍 تم استلام موقعك.",
        "catalog_near_cancelled": "✖️ أُلغي البحث بالموقع. اختر من الأزرار أدناه.",
        "catalog_near_refresh": "🔁 تحديث الموقع",
        "catalog_near_empty": "لا توجد أماكن منشورة ضمن {radius} من موقعك.",
        "catalog_near_page": "صفحة {page} من {pages}",
        "catalog_near_permission": (
            "⚠️ تعذّر قراءة موقعك.\n\n"
            "تأكد من السماح للبوت بالوصول إلى الموقع، أو أعد المحاولة."
        ),
        "catalog_near_disabled": "خدمة المواقع غير متاحة حاليًا.",
        "catalog_distance_m": "{value} م",
        "catalog_distance_km": "{value} كم",
        "catalog_map": "🗺️ اعرض على الخريطة",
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
        "menu_catalog": "🔎 Mizaj directory",
        "catalog_title": "🔎 <b>Mizaj directory — Adrar</b>",
        "catalog_subtitle": "Open data from OpenStreetMap and Wikimedia Commons.",
        "catalog_stats": "Businesses: {businesses} · Reviews: {reviews} · Users: {people}",
        "catalog_top": "⭐ Top rated",
        "catalog_new": "🆕 Newest",
        "catalog_categories": "📂 Categories",
        "catalog_cities": "🏙 Cities",
        "catalog_search": "🔍 Search",
        "catalog_favorites": "❤️ Favorites",
        "catalog_add": "➕ Add a business",
        "catalog_search_prompt": (
            "🔍 Type a business name, category, or city.\n\n"
            "Example: pharmacy, Adrar, cafe."
        ),
        "catalog_search_empty": "No matching results.",
        "catalog_search_results": "🔍 <b>Search results</b> ({total})",
        "catalog_categories_title": "📂 <b>Categories</b>",
        "catalog_cities_title": "🏙 <b>Cities</b>",
        "catalog_list_title": "🏪 <b>{title}</b> ({total})",
        "catalog_empty": "No published businesses here yet.",
        "catalog_prev": "⬅️ Previous",
        "catalog_next": "Next ➡️",
        "catalog_business_title": "🏪 <b>{name}</b>",
        "catalog_business_meta": "{category} · {city}",
        "catalog_business_rating": "⭐ Rating: {rating} ({count} reviews)",
        "catalog_business_address": "📍 {address}",
        "catalog_business_phone": "📞 {phone}",
        "catalog_business_hours": "🕒 {hours}",
        "catalog_business_source": "📚 Source: {source}",
        "catalog_business_attribution": "© {attribution}",
        "catalog_favorite": "❤️ Add to favorites",
        "catalog_unfavorite": "💔 Remove from favorites",
        "catalog_favorited": "Added to favorites.",
        "catalog_unfavorited": "Removed from favorites.",
        "catalog_reviews_button": "💬 Reviews",
        "catalog_reviews_title": "💬 <b>Reviews of {name}</b>",
        "catalog_reviews_empty": "No reviews yet. Be the first to rate.",
        "catalog_review_item": "• {score}/5 — {name} · {date}{body}",
        "catalog_review_body": "\n  “{body}”",
        "catalog_back_business": "🔙 Back to business",
        "catalog_rating_saved": "Your rating was saved: {score}/5.",
        "catalog_rating_failed": "Could not save the rating. Please try later.",
        "catalog_open_app": "📱 Open in the app",
        "catalog_kind_store": "Store",
        "catalog_kind_place": "Place",
        "catalog_kind_service": "Service",
        "catalog_error": "Could not load the directory. Please try later.",
        "catalog_disabled": "The directory is not available right now.",
        "catalog_near": "📍 Nearby places",
        "catalog_near_title": "📍 <b>Nearby places</b> ({total})",
        "catalog_near_item": "• <b>{name}</b> — {distance} · ⭐ {rating} ({count})",
        "catalog_near_prompt": (
            "📍 <b>Nearby places</b>\n\n"
            "Tap “Share my location” below and I will show you "
            "the closest businesses in Adrar."
        ),
        "catalog_near_share": "📍 Share my location",
        "catalog_near_cancel": "✖️ Cancel",
        "catalog_near_received": "📍 Location received.",
        "catalog_near_cancelled": "✖️ Location search cancelled. Pick an option below.",
        "catalog_near_refresh": "🔁 Update location",
        "catalog_near_empty": "No published places within {radius} of your location.",
        "catalog_near_page": "Page {page} of {pages}",
        "catalog_near_permission": (
            "⚠️ Could not read your location.\n\n"
            "Make sure the bot is allowed to access your location, then try again."
        ),
        "catalog_near_disabled": "Location search is not available right now.",
        "catalog_distance_m": "{value} m",
        "catalog_distance_km": "{value} km",
        "catalog_map": "🗺️ Show on the map",
        "work_status_draft": "Draft",
        "work_status_published": "Published",
        "work_status_archived": "Archived",
        "post_status_draft": "Draft",
        "post_status_published": "Published",
        "post_status_hidden": "Hidden",
    },
}
