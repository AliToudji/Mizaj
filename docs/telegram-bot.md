# بوت تلغرام

> **الحالة:** يعمل على السيرفر — خدمة `mizaj-bot.service`
> **آخر تحديث:** 2026-12-08
> **الكود:** [`bot/`](../bot)
> **البوت:** `@Mizaj_review_bot`
> **قاعدة البيانات:** PostgreSQL 16 — قاعدة `mizaj`

---

## 1. نظرة عامة

بوت تلغرام هو الواجهة الأولى لمزاج. يستقبل بيانات المستخدم من تلغرام، ينشئ حسابًا في قاعدة البيانات، ويعرض لوحة مبسطة لحالة الحساب والنشاط والتقييمات. الواجهة كلها أزرار Inline؛ لا توجد أوامر نصية باستثناء `/start` الذي يفرضه تلغرام لبدء المحادثة.

البوت يعمل عبر **Long Polling**، لذلك لا يحتاج منفذًا عامًا ولا Webhook. هذا يبسط النشر ويقلل سطح الهجوم، ويكفي لحجم MVP الحالي.

---

## 2. الميزات الحالية

- تسجيل تلقائي للمستخدم عند أول تفاعل من بيانات تلغرام.
- رسالة ترحيب خاصة عند أول تفعيل، ورسالة عودة بعده.
- لوحة حساب تعرض: الاسم، اسم المستخدم، المعرّف الرقمي، الحالة، الصفة، اللغة، بريميوم، تاريخ الانضمام، وآخر نشاط.
- لوحة إحصائيات تعرض:
  - عدد الأعمال.
  - عدد المشاركات.
  - عدد التقييمات المقدمة.
  - عدد التقييمات المستلمة.
  - متوسط التقييم من 5.
  - إجمالي مستخدمي التطبيق.
- قوائم الأعمال والمشاركات وآخر التقييمات المستلمة والمقدمة.
- كتالوج أدرار من قاعدة `mizaj_app` عبر pool ثانٍ:
  - الأعلى تقييمًا والأحدث.
  - الأقسام والمدن.
  - البحث بالاسم أو التصنيف أو المدينة.
  - تفاصيل النشاط مع صورة Wikimedia وإسنادها.
  - تقييم سريع من 1 إلى 5، وآخر المراجعات، والمفضلة.
  - زر WebApp لفتح نموذج الإضافة في التطبيق المصغّر.
- تبديل لغة الواجهة بين العربية والإنجليزية.
- حالات الحساب: `active` نشط، `pending` معلق، `banned` محظور.
- منع استخدام الأوامر النصية: أي نص غير `/start` يعيد رسالة «استخدم الأزرار».
- البوت يعمل في المحادثات الخاصة فقط.
- واجهة API اختيارية للتحقق من `initData` الخاص بـ Mini App، معطلة افتراضيًا وتستمع على `127.0.0.1` فقط.

---

## 3. واجهة الأزرار

### القائمة الرئيسية

| الزر | Callback | السلوك |
| --- | --- | --- |
| 👤 حسابي | `menu:profile` | بيانات الحساب والحالة |
| 📊 إحصائياتي | `menu:stats` | الإحصائيات مع زر تحديث |
| 🏪 أعمالي | `menu:works` | آخر 10 أعمال |
| 📝 مشاركاتي | `menu:posts` | آخر 10 مشاركات |
| ⭐ تقييماتي | `menu:ratings` | آخر 5 تقييمات مستلمة ومقدمة |
| 🔎 دليل مزاج | `cat:home` | كتالوج أدرار: الأعلى تقييمًا، الأحدث، الأقسام، المدن، البحث، المفضلة، والإضافة عبر WebApp |
| 🌐 English / العربية | `lang:en` / `lang:ar` | تبديل لغة الواجهة |
| ℹ️ حول | `menu:about` | معلومات المشروع والإصدار |

كل شاشة فرعية فيها زر **رجوع** إلى القائمة الرئيسية، وشاشة الإحصائيات فيها زر **تحديث**.

### سلوك الحالات

| الحالة | ما يراه المستخدم |
| --- | --- |
| `active` | القائمة الكاملة |
| `pending` | رسالة «الحساب قيد المراجعة» + حسابي + اللغة + حول |
| `banned` | رسالة الحظر فقط، وأي زر يعيد تنبيهًا |

الحالة الافتراضية للحساب الجديد هي `active`. تغيير الحالة يتم من قاعدة البيانات حاليًا (انظر قسم الإدارة).

---

## 4. البنية

```text
bot/
├── __init__.py          # الإصدار
├── __main__.py          # python -m bot
├── main.py              # بناء التطبيق، دورة الحياة، التشغيل
├── config.py            # قراءة متغيرات البيئة
├── db.py                # Pool + مشغّل الترحيلات
├── repository.py        # كل استعلامات SQL
├── models.py            # Dataclasses
├── initdata.py          # التحقق من Telegram WebApp initData
├── api.py               # API محلي اختياري للـ Mini App
├── handlers.py          # معالجات التحديثات وبناء الشاشات
├── keyboards.py         # الأزرار وCallback data
├── i18n.py              # نصوص عربية/إنجليزية
├── formatting.py        # تنسيق التواريخ والتقييمات وHTML
├── security.py          # تنقية السجلات من الأسرار
└── migrations/
    └── 0001_initial.sql
```

ملفات النشر:

```text
deploy/
├── mizaj-bot.service    # وحدة systemd
└── install.sh           # تثبيت/تحديث البوت
```

---

## 5. نموذج البيانات

### الجداول

#### `users`

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| `id` | `BIGSERIAL` | المفتاح الداخلي |
| `telegram_id` | `BIGINT UNIQUE` | معرّف تلغرام |
| `username` | `TEXT` | قد يكون فارغًا |
| `first_name` | `TEXT NOT NULL` | |
| `last_name` | `TEXT` | |
| `language_code` | `TEXT` | اللغة التي يرسلها تلغرام |
| `is_premium` | `BOOLEAN` | |
| `is_bot` | `BOOLEAN` | |
| `allows_write_to_pm` | `BOOLEAN` | من `initData` |
| `photo_url` | `TEXT` | من `initData` |
| `preferred_language` | `TEXT` | `ar` أو `en` |
| `status` | `TEXT` | `active` / `pending` / `banned` |
| `role` | `TEXT` | `user` / `admin` |
| `last_init_data_at` | `TIMESTAMPTZ` | آخر `auth_date` موثّق |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | يُحدّث تلقائيًا بـ trigger |
| `last_seen_at` | `TIMESTAMPTZ` | يُحدّث عند كل تفاعل |

#### `works`

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| `id` | `BIGSERIAL` | |
| `owner_id` | `BIGINT` | مرجع `users.id` |
| `title` | `TEXT` | 1–120 حرفًا |
| `description` | `TEXT` | حتى 2000 حرف |
| `category` | `TEXT` | |
| `city` | `TEXT` | |
| `status` | `TEXT` | `draft` / `published` / `archived` |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

#### `posts`

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| `id` | `BIGSERIAL` | |
| `author_id` | `BIGINT` | مرجع `users.id` |
| `body` | `TEXT` | 1–4000 حرف |
| `status` | `TEXT` | `draft` / `published` / `hidden` |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

#### `ratings`

| العمود | النوع | ملاحظات |
| --- | --- | --- |
| `id` | `BIGSERIAL` | |
| `work_id` | `BIGINT` | مرجع `works.id` |
| `from_user_id` | `BIGINT` | مرجع `users.id` |
| `to_user_id` | `BIGINT` | مرجع `users.id` |
| `score` | `SMALLINT` | 1–5 |
| `comment` | `TEXT` | حتى 1000 حرف |
| `created_at` | `TIMESTAMPTZ` | |

قيود:

- تقييم واحد لكل `(work_id, from_user_id)`.
- لا يمكن تقييم المستخدم لنفسه.
- `score` بين 1 و5.

#### `schema_migrations`

يسجل الترحيلات المطبقة، ويُدار تلقائيًا عبر `bot/db.py`.

### العرض `user_stats`

يجمع الإحصائيات في استعلام واحد:

- `works_count`: الأعمال غير المؤرشفة.
- `posts_count`: المشاركات غير المخفية.
- `ratings_given`: التقييمات التي قدمها المستخدم.
- `ratings_received`: التقييمات التي حصل عليها.
- `average_rating`: متوسط التقييم من 5، بدقة منزلتين.
- `total_users`: إجمالي المستخدمين.

---

## 6. تدفق البيانات

### من تحديثات تلغرام

1. يرسل المستخدم `/start` أو يضغط زرًا أو يكتب نصًا.
2. يستخرج البوت `effective_user` من التحديث.
3. ينفّذ `INSERT ... ON CONFLICT (telegram_id) DO UPDATE` لتحديث بيانات تلغرام و`last_seen_at`.
4. إذا كان الصف جديدًا، يظهر ترحيب أول تفعيل.
5. يبني الشاشة المطلوبة من قاعدة البيانات ويعيدها كأزرار.

هذا يعني أن بيانات الاسم واسم المستخدم واللغة والبريميوم تُحدّث تلقائيًا عند كل تفاعل، ولا تعتمد على إدخال يدوي.

### من `initData` الخاص بـ Mini App

1. ترسل الواجهة `init_data` إلى `POST /api/session`.
2. يتحقق الخادم من التوقيع و`auth_date`.
3. يستخرج `user` ويحوّله إلى `UserPayload`.
4. ينفّذ نفس عملية `upsert`.
5. يعيد بيانات الحساب والإحصائيات كـ JSON.

هذا المسار معطّل افتراضيًا (`WEBAPP_ENABLED=false`) حتى تُجهّز واجهة Mini App ومسار عام آمن.

---

## 7. التحقق من `initData`

التطبيق يتبع خوارزمية تلغرام الرسمية في [`bot/initdata.py`](../bot/initdata.py):

1. تحليل `init_data` كـ query string وإزالة `hash`.
2. ترتيب الحقول أبجديًا وبناء `data_check_string` بصيغة `key=value` مفصولة بسطر جديد.
3. اشتقاق مفتاح سري:
   `secret_key = HMAC_SHA256("WebAppData", bot_token)`
4. حساب:
   `calculated_hash = HMAC_SHA256(secret_key, data_check_string)`
5. مقارنة `calculated_hash` مع `hash` باستخدام `hmac.compare_digest` (مقارنة ثابتة الزمن).

قيود إضافية:

- رفض الحقول المكررة.
- رفض `auth_date` الأقدم من `INIT_DATA_MAX_AGE` (الافتراضي 24 ساعة).
- رفض `auth_date` المستقبلي بأكثر من 60 ثانية.
- التحقق من `user.id` و`first_name` والحدود القصوى للحقول.
- عدم تسجيل `init_data` أو التوكن أو بيانات المستخدم في السجلات.
- رسائل الخطأ ثابتة وغير حساسة (`bad_hash`, `auth_date_expired`, ...).

---

## 8. الإعدادات

تُقرأ من متغيرات البيئة أو من `.env` محليًا. لا تُرفع القيم الحقيقية إلى Git.

| المتغير | إلزامي | الافتراضي | الوصف |
| --- | --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | نعم | — | توكن البوت من BotFather |
| `DATABASE_URL` | نعم | — | رابط PostgreSQL لقاعدة المجتمع `mizaj` |
| `CATALOG_DATABASE_URL` | لا | — | رابط قاعدة الكتالوج `mizaj_app`؛ عند غيابه يختفي زر الدليل |
| `APP_ENV` | لا | `production` | بيئة التشغيل |
| `LOG_LEVEL` | لا | `INFO` | مستوى السجلات |
| `INIT_DATA_MAX_AGE` | لا | `86400` | صلاحية `initData` بالثواني |
| `WEBAPP_ENABLED` | لا | `false` | تشغيل API المحلي |
| `WEBAPP_HOST` | لا | `127.0.0.1` | عنوان الاستماع |
| `WEBAPP_PORT` | لا | `8081` | منفذ الاستماع |
| `WEBAPP_ORIGIN` | لا | — | أصل CORS المسموح، ويُستخدم لبناء روابط أزرار WebApp في الكتالوج |

> `DATABASE_URL` يمكن استبداله بـ `DB_HOST` و`DB_PORT` و`DB_NAME` و`DB_USER` و`DB_PASSWORD`، لكن `config.py` الحالي يقرأ `DATABASE_URL` مباشرة.

---

## 9. التشغيل المحلي

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt

cp .env.example .env
# املأ TELEGRAM_BOT_TOKEN وDATABASE_URL محليًا فقط.

python -m bot.main
# أو
python -m bot
```

### الاختبارات

```bash
python3 -m unittest discover -s tests -v
```

الاختبارات الحالية تغطي:

- صحة `initData` والتوقيع والانتهاء والحقول.
- تنسيق التواريخ والتقييمات وHTML.
- اكتمال مفاتيح الترجمة.
- تنقية السجلات من التوكن وروابط قاعدة البيانات.

---

## 10. النشر على السيرفر

### المتطلبات

- Ubuntu 24.04 (أو Debian حديث).
- Python 3.12.
- PostgreSQL 16.
- `python3-venv`.
- وصول Git إلى المستودع.

### أول نشر

```bash
# 1) اعتماديات النظام
apt-get update
apt-get install -y python3-venv

# 2) الكود
git clone https://github.com/AliToudji/Mizaj.git /opt/mizaj-bot

# 3) ملف الأسرار (600)
install -d -m 700 /etc/mizaj-bot
install -m 600 /dev/null /etc/mizaj-bot/bot.env
# اكتب فيه:
# TELEGRAM_BOT_TOKEN=...
# DATABASE_URL=postgresql://...

# 4) التثبيت والتشغيل
cd /opt/mizaj-bot
bash deploy/install.sh
```

`install.sh` ينشئ `.venv`، يثبّت `requirements.txt`، يثبّت وحدة systemd، ويفعّل الخدمة ويعيد تشغيلها.

### التحديث

```bash
cd /opt/mizaj-bot
BRANCH=main bash deploy/install.sh
```

### التحقق

```bash
systemctl is-active mizaj-bot
journalctl -u mizaj-bot -n 50 --no-pager
```

من المتوقع أن تظهر سجلات مشابهة لـ:

```text
Database ready (migrations applied=0, users=N)
Bot @Mizaj_review_bot is running
Application started
```

### السجلات

```bash
journalctl -u mizaj-bot -f
```

### إعادة التشغيل والإيقاف

```bash
systemctl restart mizaj-bot
systemctl stop mizaj-bot
systemctl disable --now mizaj-bot
```

---

## 11. الإدارة والتشغيل

### تغيير حالة مستخدم

```bash
set -a
. /root/.mizaj-db.env
set +a

psql "$DATABASE_URL" -c \
  "UPDATE users SET status = 'pending' WHERE telegram_id = 123456789;"
```

القيم المسموحة: `active`, `pending`, `banned`. يسري التغيير عند التفاعل التالي؛ لا توجد ذاكرة مؤقتة.

### ترقية مشرف

```bash
psql "$DATABASE_URL" -c \
  "UPDATE users SET role = 'admin' WHERE telegram_id = 123456789;"
```

> لا توجد لوحة إدارة داخل البوت بعد. الإدارة عبر SQL موثقة ومقصودة في هذه المرحلة.

### النسخ الاحتياطي

```bash
umask 077
set -a
. /root/.mizaj-db.env
set +a
pg_dump "$DATABASE_URL" -Fc -f "/root/backups/mizaj-$(date +%F).dump"
```

يُنصح بنسخة يومية واختبار استعادة دوري. لا تطبع `DATABASE_URL`.

### الترحيلات

- أضف ملفًا جديدًا في `bot/migrations/` بالاسم `0002_description.sql`.
- لا تعدّل ترحيلًا طُبّق بالفعل.
- الترحيلات تُطبق تلقائيًا عند بدء الخدمة، وتُسجل في `schema_migrations`.
- اختبر الترحيل على نسخة من قاعدة البيانات قبل الإنتاج.

### تدوير التوكن

1. أنشئ توكنًا جديدًا من BotFather (أو ألغِ القديم).
2. حدّث `TELEGRAM_BOT_TOKEN` في `/etc/mizaj-bot/bot.env`.
3. `systemctl restart mizaj-bot`.
4. تحقق من `journalctl` ومن `getMe`.

---

## 12. الأمان

- التوكن موجود فقط في `/etc/mizaj-bot/bot.env` بصلاحيات `600`، ولا يُرفع إلى Git.
- سجلات `httpx` و`httpcore` مخفية لمنع ظهور روابط تحتوي التوكن.
- أي استثناء يُنقّى عبر `bot/security.py` قبل تسجيله.
- `initData` يُتحقق منه على الخادم فقط، ولا يُسجّل.
- استعلامات SQL مُعاملة (parameterized).
- مخرجات المستخدم تُهرّب قبل إرسالها بـ HTML.
- البوت لا يفتح منفذًا عامًا؛ Long Polling فقط.
- API الاختياري يستمع على `127.0.0.1` فقط، ومعطّل افتراضيًا.
- قبل فتح API للعامة: أضف HTTPS، CORS محدودًا، Rate limiting، ومراقبة.
- قاعدة البيانات يستخدمها دور `mizaj` غير الإداري، والاتصال محلي فقط.

---

## 13. استكشاف الأخطاء

| العرض | السبب المحتمل | الحل |
| --- | --- | --- |
| الخدمة `inactive` أو تعيد التشغيل | خطأ إعداد أو قاعدة بيانات | `journalctl -u mizaj-bot -n 100` |
| `TELEGRAM_BOT_TOKEN is required` | ملف البيئة غير محمّل | تحقق من `EnvironmentFile` والصلاحيات |
| `401 Unauthorized` من تلغرام | توكن خاطئ أو ملغى | حدّث التوكن من BotFather |
| `Conflict: terminated by other getUpdates` | نسخة أخرى تعمل بنفس التوكن | أوقف النسخة الأخرى |
| `password authentication failed` | `DATABASE_URL` خاطئ | راجع `/root/.mizaj-db.env` |
| `ModuleNotFoundError` | venv أو الاعتماديات ناقصة | `bash deploy/install.sh` |
| البوت لا يرد | لم يبدأ المستخدم المحادثة | أرسل `/start` في محادثة خاصة |
| أزرار لا تعمل | رسالة قديمة أو Callback قديم | أرسل `/start` من جديد |

---

## 14. الحدود وخارطة الطريق

غير منفذ حاليًا:

- إضافة/تعديل الأعمال والمشاركات من داخل البوت.
- كتابة التقييمات من البوت.
- لوحة إدارة للمشرفين.
- إشعارات تلغرام.
- Pagination للقوائم.
- واجهة Mini App الفعلية وربطها بالـ API.
- فتح API للعامة عبر Cloudflare Tunnel.
- Rate limiting وAudit log.

هذه العناصر تُبنى في مراحل لاحقة، ويجب تحديث هذا الملف مع كل تغيير.

---

## 15. مراجع

- [Telegram Bot API](https://core.telegram.org/bots/api)
- [Validating data received via the Mini App](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
- [python-telegram-bot documentation](https://docs.python-telegram-bot.org/)
- [asyncpg documentation](https://magicstack.github.io/asyncpg/)
- [ADR-0001 — بوت تلغرام بـ Python وPostgreSQL](adr/0001-telegram-bot-stack.md)
- [دليل السيرفر](operations/server.md)
- [دليل Git وسير العمل](git-workflow.md)
