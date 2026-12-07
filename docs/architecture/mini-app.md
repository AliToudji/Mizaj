# معمار تطبيق مزاج

> **الحالة:** معتمد — الإصدار الأول من الـ MVP.
> **آخر تحديث:** 2026-12-08

---

## 1. نظرة عامة

مزاج تطبيق مصغّر داخل تلغرام (Telegram Mini App) لاكتشاف المتاجر والأماكن والخدمات وتقييمها. يتكوّن من واجهة React تعمل داخل WebView تلغرام، وAPI مستقل على Fastify، وقاعدة PostgreSQL.

```text
Telegram WebView
      │  initData + HTTPS
      ▼
Cloudflare Pages  ──  mizaj.asynctric.cc.cd
      │  fetch + JWT
      ▼
Cloudflare Tunnel ──  mizaj-api.asynctric.cc.cd
      │
      ▼
Fastify API (127.0.0.1:8787)
      │
      ▼
PostgreSQL 16 (127.0.0.1:5432) — قاعدة mizaj_app
```

---

## 2. الواجهة (apps/web)

| البند | القرار |
| --- | --- |
| الإطار | React 19 + TypeScript |
| البناء | Vite 6 |
| التوجيه | React Router 7 (`BrowserRouter`) |
| جلب البيانات | TanStack React Query 5 |
| الأيقونات | Lucide React |
| التصميم | ثيم واتساب، RTL، هاتف أولًا، وضع فاتح وداكن |
| الخط | Cairo من Google Fonts |
| الاستضافة | Cloudflare Pages — مشروع `mizaj` |

### البنية

```text
src/
├── components/   # الهيدر، التبويبات، الدرج، البطاقات، الحالات
├── context/      # المصادقة والتنبيهات (Toast)
├── lib/          # API client، Telegram SDK، التنسيق، الاستعلامات
├── pages/        # الصفحات والمسارات
├── App.tsx       # المزوّدات والمسارات
├── main.tsx      # نقطة الدخول
├── styles.css    # نظام التصميم الكامل
└── types.ts      # أنواع البيانات المشتركة
```

### المسارات

| المسار | الصفحة |
| --- | --- |
| `/` | الرئيسية |
| `/stores` | المتاجر |
| `/places` | الأماكن |
| `/people` | الأشخاص |
| `/people/:id` | ملف شخص |
| `/business/:idOrSlug` | تفاصيل نشاط ومراجعاته |
| `/search` | البحث |
| `/add` | إضافة نشاط |
| `/favorites` | المفضلة |
| `/profile` | حسابي |
| `/about` | حول مزاج |
| `*` | صفحة غير موجودة |

### الهيدر والتنقل

- هيدر ثابت: أقصى اليمين زر القائمة (يفتح درجًا جانبيًا)، بجانبه شعار «مزاج»، وأقصى اليسار زر البحث.
- تبويبات سفلية بأيقونات فقط، وترتيبها في RTL: أماكن، متاجر، الرئيسية (زر مرتفع في المنتصف)، أشخاص، إضافة.
- شاشة تحميل أولية سريعة مع أنميشن، ودرج جانبي بحساب المستخدم وروابط الخدمات.

### المصادقة في الواجهة

1. عند الإقلاع تُهيّأ `Telegram.WebApp` (`ready()` و`expand()`).
2. تُقرأ `initData` وتُرسل إلى `POST /api/auth/telegram`.
3. يُخزَّن JWT في `sessionStorage` فقط.
4. في حال عدم وجود تلغرام، يعمل التطبيق كزائر للتصفح، وتُطلب المصادقة عند الإضافة أو المراجعة أو المفضلة.

---

## 3. الـ API (apps/api)

| البند | القرار |
| --- | --- |
| الإطار | Fastify 5 + TypeScript |
| قاعدة البيانات | PostgreSQL 16 عبر `pg` Pool |
| التحقق | Zod |
| المصادقة | JWT (HS256) لمدة 7 أيام + تحقق HMAC من `initData` |
| الأمان | Helmet، CORS، Rate limiting، تحقق من المدخلات |
| النشر | systemd على السيرفر مباشرة، بلا Docker |

### الطبقات

```text
src/
├── app.ts        # بناء التطبيق، الـ plugins، معالج الأخطاء
├── index.ts      # الإقلاع والإغلاق الآمن
├── config.ts     # قراءة متغيرات البيئة والتحقق منها
├── auth.ts       # تحقق initData + توقيع/فحص JWT
├── db.ts         # Pool + withTransaction
├── mappers.ts    # تحويل صفوف PostgreSQL إلى JSON
├── routes/       # auth, users, home, businesses
├── services/     # منطق المستخدمين والأعمال
└── types.ts      # تعريفات Fastify والأدوار
```

### التحقق من Telegram initData

1. تُستخرج الحقول ما عدا `hash`.
2. تُرتّب أبجديًا وتُجمع بـ `\n`.
3. `secret = HMAC_SHA256("WebAppData", bot_token)`.
4. `computed = HMAC_SHA256(secret, data_check_string)`.
5. تُقارن بـ `hash` مقارنة زمنية ثابتة.
6. يُرفض الطلب إذا كان `auth_date` أقدم من 24 ساعة أو في المستقبل.
7. يُنشأ/يُحدَّث المستخدم بـ `telegram_id`، وتُحفظ `photo_url` كرابط فقط دون تنزيل الصورة.

### الأمان

- `TELEGRAM_BOT_TOKEN` و`JWT_SECRET` على السيرفر فقط.
- لا تُسجَّل `initData` أو Authorization في السجلات (redaction).
- كل الكتابات تتحقق من المدخلات على الخادم.
- استعلامات SQL مُعاملة (parameterized).
- Rate limit عام 240 طلبًا/دقيقة لكل IP.
- CORS يسمح فقط بنطاق الإنتاج `https://mizaj.asynctric.cc.cd`.

---

## 4. نموذج البيانات

قاعدة التطبيق: `mizaj_app` (معزولة عن قاعدة البوت `mizaj`).

| الجدول | الغرض | ملاحظات |
| --- | --- | --- |
| `users` | مستخدمو التطبيق | `telegram_id` فريد، `photo_url` رابط، `role` و`status` |
| `businesses` | المتاجر والأماكن والخدمات | `kind`: store/place/service، `slug` فريد، `contacts` JSONB |
| `reviews` | المراجعات | تقييم 1–5، مراجعة واحدة لكل مستخدم لكل نشاط |
| `favorites` | المفضلة | مفتاح مركّب (user, business) |
| `reports` | الإبلاغ | target_type + target_id + reason |
| `business_stats` | عرض تجميعي | متوسط التقييم وعدد المراجعات |
| `schema_migrations` | سجل الترحيلات | يُدار بواسطة `scripts/migrate.ts` |

### العلاقات

- `businesses.owner_id → users.id` (SET NULL عند حذف المستخدم).
- `reviews.business_id → businesses.id` (CASCADE).
- `reviews.user_id → users.id` (CASCADE).
- `favorites` → users/businesses (CASCADE).
- `reports.reporter_id → users.id` (SET NULL).

### الفهارس

- `pg_trgm` للبحث النصي في أسماء وأنشطة المستخدمين والأعمال.
- فهارس على `kind/status`، `category`، `city`، `owner_id`.
- فهرس مراجعات منشورة لكل نشاط ومستخدم.
- فهرس حالة البلاغات وتاريخها.

---

## 5. عقد الـ API

كل الاستجابات داخل غلاف موحّد:

```json
{ "ok": true, "data": { } }
```

```json
{
  "ok": false,
  "error": { "code": "validation_error", "message": "...", "details": [] }
}
```

التفاصيل الكاملة في [`docs/api/README.md`](../api/README.md).

---

## 6. الاستضافة والقيود

- Cloudflare Pages (الخطة المجانية) لاستضافة الواجهة.
- Cloudflare Tunnel لبثّ الـ API من `127.0.0.1:8787` دون فتح منافذ.
- PostgreSQL محلي على السيرفر فقط.
- شهادة Universal SSL المجانية تغطي `asynctric.cc.cd` و`*.asynctric.cc.cd` فقط، لذلك استُخدم `mizaj-api.asynctric.cc.cd` (مستوى أول) بدلًا من `api.mizaj...` (مستوى ثانٍ غير مشمول).
- لا Docker؛ الخدمات عبر systemd.

---

## 7. خارج النطاق الحالي

- رفع الصور وتخزينها (الصور تأتي من تلغرام كروابط).
- الدردشة الفورية والإشعارات.
- لوحة إدارة كاملة.
- الدفع أو الاشتراكات.
- تطبيقات iOS/Android أصلية.
