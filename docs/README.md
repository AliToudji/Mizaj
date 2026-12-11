# وثائق Mizaj

هذا المجلد هو المصدر الرسمي لتوثيق المشروع. كل تغيير مؤثر يجب أن يحدّث الوثائق ذات الصلة في نفس الـ Pull Request.

## الروابط الحية

| الخدمة | الرابط |
| --- | --- |
| التطبيق | <https://mizaj.asynctric.cc.cd> |
| الـ API | <https://mizaj-api.asynctric.cc.cd/health> |
| البوت | <https://t.me/Mizaj_review_bot> |

## ابدأ من هنا

- [تعريف المشروع والنطاق](../PROJECT.md)
- [دليل الوكلاء](../AGENTS.md)
- [دليل Git وسير العمل](git-workflow.md)
- [سياسة التوثيق](documentation.md)
- [بوت تلغرام](telegram-bot.md)
- [البحث الجغرافي والخريطة](features/geo-map.md)
- [قالب قرار معماري (ADR)](adr/0000-template.md)
- [دليل المساهمة](../CONTRIBUTING.md)

## خريطة الوثائق

| المسار | المحتوى |
| --- | --- |
| `PROJECT.md` | الرؤية، المستخدمون، نطاق MVP، نموذج البيانات، وخارطة الطريق |
| `AGENTS.md` | قواعد عمل الوكلاء، Git، الأمان، والتسليم |
| `docs/git-workflow.md` | الفروع، الـ commits، الـ PRs، المراجعة، والدمج |
| `docs/documentation.md` | متى وكيف نكتب الوثائق |
| `docs/telegram-bot.md` | تشغيل بوت تلغرام، أزراره، نموذج بياناته، ونشره |
| `docs/features/geo-map.md` | البحث الجغرافي، الخريطة، عقود الـ API المكانية، وتدفّق «الأماكن القريبة» في البوت |
| `docs/architecture/mini-app.md` | معمار تطبيق الويب المصغّر، الطبقات، والمسارات |
| `docs/api/README.md` | عقد الـ API، المصادقة، والأخطاء |
| `docs/adr/` | قرارات معمارية موثقة |
| `docs/adr/0001-telegram-bot-stack.md` | قرار بنية بوت تلغرام (Python + PostgreSQL) |
| `docs/adr/0003-mini-app-stack.md` | اعتماد React وFastify وPostgreSQL للواجهة |
| `docs/adr/0004-app-database-isolation.md` | عزل قاعدة التطبيق عن قاعدة البوت |
| `docs/adr/0005-geo-search-and-clustering.md` | قرار البحث الجغرافي وتجميع العناقيد على الخادم |
| `docs/product/` | الرؤية، النطاق، المستخدمون، والمتطلبات |
| `docs/architecture/` | التصميم، نموذج البيانات، والحدود التقنية |
| `docs/api/` | عقود واجهات البرمجة |
| `docs/operations/server.md` | عتاد السيرفر، swap وzram، PostgreSQL، والخدمات |
| `docs/operations/deployment.md` | النشر، النفق، Cloudflare Pages، والتراجع |
| `docs/operations/` | التشغيل، النشر، والاستجابة للحوادث |

## قواعد سريعة

- العربية أولًا، مع استخدام المصطلحات التقنية الإنجليزية عند الحاجة.
- الوثائق جزء من الـ PR وليست مهمة لاحقة.
- لا تُدرج أسرارًا أو بيانات اعتماد أو معلومات شخصية حساسة.
- حدّث هذا الفهرس عند إضافة وثيقة جديدة.
- استخدم روابط نسبية بين ملفات `docs/`.
- راجع الوثائق كما تراجع الكود.
