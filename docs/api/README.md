# عقد الـ API

> **القاعدة:** `https://mizaj-api.asynctric.cc.cd`
> **الإصدار:** 0.1.0
> **آخر تحديث:** 2026-12-11

---

## 1. الغلاف العام

### نجاح

```json
{ "ok": true, "data": { } }
```

### خطأ

```json
{
  "ok": false,
  "error": {
    "code": "validation_error",
    "message": "تحقق من البيانات المدخلة.",
    "details": [{ "path": "rating", "message": "..." }]
  }
}
```

### رؤوس

| الرأس | القيمة |
| --- | --- |
| `Content-Type` | `application/json` |
| `Authorization` | `Bearer <JWT>` عند الحاجة |

### رموز الأخطاء الشائعة

| الرمز | HTTP | المعنى |
| --- | --- | --- |
| `unauthorized` | 401 | جلسة غير صالحة أو منتهية |
| `validation_error` | 400 | مدخلات غير صالحة |
| `business_not_found` | 404 | النشاط غير موجود |
| `user_not_found` | 404 | المستخدم غير موجود |
| `conflict` | 409 | تكرار غير مسموح |
| `rate_limited` | 429 | تجاوز حد الطلبات |
| `internal_error` | 500 | خطأ غير متوقع |

---

## 2. المصادقة

### `POST /api/auth/telegram`

يتحقق من `initData` القادمة من تلغرام، ينشئ الحساب تلقائيًا عند أول دخول، ويعيد JWT.

**المصادقة:** لا يحتاج توكن.

```json
{ "initData": "query_id=...&user=...&auth_date=...&hash=..." }
```

**الاستجابة:**

```json
{
  "ok": true,
  "data": {
    "token": "eyJ...",
    "isNew": true,
    "user": {
      "id": "uuid",
      "firstName": "علي",
      "lastName": "توجي",
      "username": "ali",
      "photoUrl": "https://t.me/i/userpic/...",
      "isPremium": false,
      "role": "user",
      "createdAt": "2026-12-08T00:00:00.000Z"
    }
  }
}
```

- JWT صالح 7 أيام.
- `photo_url` يُعرض من تلغرام ولا يُخزَّن الملف على السيرفر.

### `GET /api/me`

يعيد المستخدم الحالي مع عدّادات المراجعات والمفضلة والأنشطة.

**المصادقة:** مطلوبة.

---

## 3. الرئيسية والبحث

### `GET /api/home`

بيانات الصفحة الرئيسية: أحدث الأنشطة، الأعلى تقييمًا، الأماكن، التصنيفات، الإحصاءات، وأحدث الأشخاص.

**المصادقة:** اختيارية (لإظهار المفضلة). عند إرسال توكن مستخدم يعيد الحقلان الإضافيان:

- `followingFeed`: آخر 6 أنشطة للأشخاص الذين يتابعهم المستخدم.
- `suggestedPeople`: حتى 6 أشخاص مقترحين للمتابعة، مع استبعاد المستخدم نفسه والمتابَعين مسبقًا.

### `GET /api/search?q=...`

بحث موحّد في الأنشطة والأشخاص. يعيد نتائج فارغة إذا كان الاستعلام أقل من حرفين.

**المصادقة:** اختيارية.

### `GET /api/suggest?q=...`

اقتراحات سريعة للبحث: حتى 6 أنشطة، و5 تصنيفات، و5 مدن مطابقة.

**المصادقة:** لا يحتاج توكن.

### `GET /api/meta`

التصنيفات والمدن المتاحة مع عدد الأنشطة، مع تفصيل حسب نوع النشاط:

```json
{
  "categories": [{ "category": "مقاهي", "count": 12 }],
  "cities": [{ "city": "أدرار", "count": 40 }],
  "kinds": ["store", "place", "service"],
  "kindStats": [{ "kind": "place", "count": 40 }],
  "kindCategories": [{ "kind": "place", "category": "مقاهي", "count": 7 }],
  "kindCities": [{ "kind": "place", "city": "أدرار", "count": 30 }]
}
```

تستخدمها الواجهة لبناء فلاتر لا تعرض خيارات فارغة.

---

## 4. الأنشطة

### `GET /api/businesses`

| المعامل | النوع | الافتراضي | الوصف |
| --- | --- | --- | --- |
| `kind` | `store \| place \| service` | — | نوع النشاط |
| `q` | string | `''` | بحث نصي |
| `category` | string | `''` | تصنيف |
| `city` | string | `''` | مدينة |
| `sort` | `newest \| rating \| reviews \| name` | `newest` | الترتيب |
| `page` | number | `1` | الصفحة |
| `limit` | number | `20` | الحد الأقصى 50 |

**الاستجابة:** `{ items, total, page, limit }`.

### `POST /api/businesses/suggestions`

يقترح المستخدم نشاطًا جديدًا بحالة `pending` بدل النشر المباشر. يمر بنفس تحقق `POST /api/businesses`، ويظهر للمشرف في قائمة الانتظار.

**المصادقة:** مطلوبة.

### إدارة الاقتراحات

| المسار | المصادقة | السلوك |
| --- | --- | --- |
| `GET /api/admin/businesses/pending` | مشرف | الأنشطة المعلقة |
| `POST /api/admin/businesses/:id/approve` | مشرف | نشر الاقتراح |
| `POST /api/admin/businesses/:id/reject` | مشرف | رفض/إخفاء الاقتراح |

كل مسارات الإدارة تتحقق من `role = 'admin'` في قاعدة البيانات، وليس من العميل.

### `GET /api/businesses/:idOrSlug`

تفاصيل نشاط مع مراجعاته وتوزيع التقييمات ومراجعة المستخدم الحالي إن وجدت.

**المصادقة:** اختيارية.

تضيف الاستجابة:

- `images`: صور النشاط مع `matchType` (`exact` صورة المكان، `nearby` من محيطه، `category` توضيحية، `upload` من المالك)، و`license`، و`attribution`، و`sourceUrl`، والأبعاد.
- `followedActivity`: آخر تفاعلات الأشخاص الذين يتابعهم المستخدم مع هذا النشاط (فارغة للزائر).

### `GET /api/businesses/mine`

أنشطة المستخدم الحالي.

**المصادقة:** مطلوبة.

### `POST /api/businesses`

إنشاء نشاط.

**المصادقة:** مطلوبة.

```json
{
  "kind": "store",
  "name": "متجر النخبة",
  "category": "إلكترونيات",
  "description": "وصف اختياري",
  "city": "طرابلس",
  "address": "شارع ...",
  "contacts": { "phone": "0910000000", "whatsapp": "218910000000" },
  "openingHours": "9:00 — 18:00"
}
```

- `contacts` يجب أن يحتوي وسيلة تواصل واحدة على الأقل.
- الحقول المسموحة: `phone`, `whatsapp`, `website`, `email`, `telegram`, `instagram`.

### `PATCH /api/businesses/:id`

تحديث نشاط يملكه المستخدم. كل الحقول اختيارية.

**المصادقة:** مطلوبة.

### `DELETE /api/businesses/:id`

إخفاء نشاط يملكه المستخدم (soft delete).

**المصادقة:** مطلوبة.

### `POST /api/businesses/:id/favorite`

إضافة/إزالة من المفضلة (toggle). الاستجابة `{ favorite: boolean }`.

**المصادقة:** مطلوبة.

### `GET /api/favorites`

الأنشطة المفضلة للمستخدم.

**المصادقة:** مطلوبة.

---

## 5. المراجعات

### `POST /api/businesses/:id/reviews`

إنشاء مراجعة أو تحديث مراجعة موجودة لنفس المستخدم.

**المصادقة:** مطلوبة.

```json
{ "rating": 5, "body": "تجربة ممتازة" }
```

- `rating` عدد صحيح 1–5.
- `body` اختياري حتى 2000 حرف.

### `DELETE /api/reviews/:id`

إخفاء مراجعة يملكها المستخدم.

**المصادقة:** مطلوبة.

---

## 6. الأشخاص

### `GET /api/people?q=...&page=1&limit=20`

قائمة المستخدمين مع عدد المراجعات وعدد المتابعين وحالة المتابعة للمستخدم الحالي.

### `GET /api/people/:id`

ملف مستخدم مع آخر مراجعاته وآخر أنشطته (`activities`).

### `POST /api/users/:id/follow`

متابعة/إلغاء متابعة (toggle). يعيد `{ following, followersCount }`.

**المصادقة:** مطلوبة.

### `GET /api/users/:id/followers?page=1&limit=20`

متابعو المستخدم.

### `GET /api/users/:id/following?page=1&limit=20`

الأشخاص الذين يتابعهم المستخدم.

### `GET /api/feed/following?page=1&limit=20`

آخر الأنشطة (مراجعات، مفضلة، أنشطة مضافة) للأشخاص الذين يتابعهم المستخدم.

**المصادقة:** مطلوبة.

---

## 7. الصور

### `POST /api/businesses/:id/images`

رفع صورة يملكها صاحب النشاط أو المشرف. تُرسل كـJSON بعد ضغطها في المتصفح:

```json
{ "dataUrl": "data:image/jpeg;base64,...", "caption": "وصف اختياري" }
```

- الصيغ: JPG أو PNG أو WebP، والحد الافتراضي `MAX_UPLOAD_MB=5` بعد الضغط.
- يتحقق الخادم من MIME وMagic bytes والأبعاد، ويحد الصور بـ12 صورة لكل نشاط.
- أول صورة تصبح الغلاف تلقائيًا إن لم يكن للنشاط غلاف.

**المصادقة:** مطلوبة.

### `DELETE /api/images/:id`

حذف صورة والملف المرتبط بها. إن كانت هي الغلاف يُرقّى أول ملف متبقٍ.

**المصادقة:** مطلوبة.

### `POST /api/businesses/:id/images/:imageId/cover`

تعيين صورة غلافًا للنشاط.

**المصادقة:** مطلوبة.

### `GET /uploads/:filename`

خدمة ملفات الصور المرفوعة من `UPLOAD_DIR` مع `cache-control: immutable`. لا تحتاج توكن.

---

## 8. الصحة

### `GET /health`

```json
{
  "ok": true,
  "data": { "service": "mizaj-api", "db": "up", "time": "..." }
}
```

يعيد `503` مع `db_unavailable` إذا تعذّر الوصول لقاعدة البيانات.

---

## 9. ملاحظات

- جميع الطلبات تمر عبر Rate limit عام (240/دقيقة/IP).
- CORS يسمح بنطاق الإنتاج `https://mizaj.asynctric.cc.cd` فقط.
- لا تُرسل `initData` إلا إلى الـ API عبر HTTPS.
- لا تُخزَّن صور المستخدمين؛ يُحفظ الرابط فقط.
