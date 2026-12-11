# Ali Mizaj — مزاج

> دليل اجتماعي للأعمال والخدمات داخل تلغرام: يكتشف المستخدمون الأنشطة، يقيّمونها، ويتواصلون مع أصحابها.

[![Status](https://img.shields.io/badge/status-MVP-2ea44f)](#حالة-المشروع)
[![App](https://img.shields.io/badge/App-mizaj.asynctric.cc.cd-008069)](https://mizaj.asynctric.cc.cd)
[![Bot](https://img.shields.io/badge/Telegram-%40Mizaj__review__bot-26A5E4)](https://t.me/Mizaj_review_bot)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev/)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000)](https://fastify.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1)](https://www.postgresql.org/)

---

## ما هو مزاج؟

مزاج تطبيق تلغرام مصغر (Mini App) لاكتشاف الأعمال والخدمات وتقييمها. الهدف هو منح أصحاب الأعمال الصغيرة حضورًا بسيطًا داخل تلغرام، ومنح المستخدمين طريقة سريعة لاكتشاف الخدمات والثقة بها عبر تقييمات حقيقية.

**الواجهتان المنفذتان:**

- **Mini App:** <https://mizaj.asynctric.cc.cd> — واجهة React بثيم واتساب، عربية وRTL، تعمل داخل تلغرام أو كزائر.
- **البوت:** [@Mizaj_review_bot](https://t.me/Mizaj_review_bot) — لوحة أزرار كاملة للتسجيل والإحصاءات والأعمال والتقييمات.

---

## الميزات الحالية

### Mini App

- تسجيل تلقائي من `initData` فور فتح التطبيق، دون حفظ صور المستخدمين (يُحفظ الرابط فقط).
- الرئيسية، المتاجر، الأماكن، الأشخاص، البحث، المفضلة، حسابي، وصفحة النشاط.
- متابعة الأشخاص، وموجز «من متابعتك»، وأنشطة المتابَعين داخل صفحات الأنشطة.
- خريطة موقع النشاط مع الاتجاهات، واختيار الموقع على الخريطة عند الإضافة.
- معرض صور مع عرض مكبّر، وصور Wikimedia موثّقة الترخيص، ورفع صور من صاحب النشاط.
- إضافة نشاط مع التحقق من وسائل التواصل، وتقييم من 1 إلى 5، وتحديث المراجعة.
- هيدر ثابت، درج جانبي، تبويبات سفلية بأيقونات، وضع فاتح وداكن، وشاشة تحميل.
- جلسة JWT لمدة 7 أيام، وRate limiting، وتحقق خادمي كامل.

### البوت

- تسجيل تلقائي للمستخدم من بيانات تلغرام (الاسم، اسم المستخدم، اللغة، بريميوم).
- رسالة ترحيب عند أول تفعيل فقط.
- لوحة أزرار كاملة: حسابي، إحصائياتي، أعمالي، مشاركاتي، تقييماتي، حول، وتبديل اللغة.
- إحصائيات: الأعمال، المشاركات، التقييمات المقدمة والمستلمة، المتوسط من 5، وإجمالي المستخدمين.
- حالات الحساب: `active` / `pending` / `banned`.
- واجهة عربية أولًا مع تبديل إنجليزي.
- تحقق خادمي من `initData` عبر HMAC-SHA256.

---

## البنية

```text
.
├── apps/
│   ├── web/              # واجهة React 19 + Vite 6 + TypeScript
│   └── api/              # Fastify 5 + PostgreSQL + Zod + JWT
├── bot/                  # بوت تلغرام (Python 3.12 + python-telegram-bot)
├── tests/                # اختبارات البوت (unittest)
├── deploy/               # systemd unit + installer للبوت
├── docs/                 # المعمار، الـ API، النشر، ADR، ودليل البوت
├── PROJECT.md            # تعريف المشروع والنطاق
└── AGENTS.md             # قواعد العمل للوكلاء
```

| المكوّن | التقنية | الاستضافة |
| --- | --- | --- |
| الواجهة | React 19 + Vite 6 + React Router + React Query | Cloudflare Pages — `mizaj.asynctric.cc.cd` |
| الـ API | Fastify 5 + TypeScript + PostgreSQL 16 | systemd على السيرفر — `mizaj-api.asynctric.cc.cd` |
| البوت | Python 3.12 + python-telegram-bot | `mizaj-bot.service` |
| قاعدة البيانات | PostgreSQL 16 | `mizaj_app` للتطبيق، `mizaj` للبوت |

---

## تشغيل سريع

### Mini App

```bash
git clone https://github.com/AliToudji/Mizaj.git
cd Mizaj

cp .env.example .env
# املأ TELEGRAM_BOT_TOKEN وJWT_SECRET، واجعل DATABASE_URL يشير إلى mizaj_app.

set -a && . ./.env && set +a

cd apps/api
npm install
npm run build
node dist/scripts/migrate.js
node dist/scripts/seed.js
npm run dev
```

وفي نافذة أخرى:

```bash
cd apps/web
npm install
VITE_API_URL=http://127.0.0.1:8787 npm run dev
```

الواجهة على `http://localhost:5173`، والـ API على `http://127.0.0.1:8787`.

### البوت

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt

# اجعل DATABASE_URL يشير إلى قاعدة mizaj (قاعدة البوت).
python -m bot.main
```

---

## الاختبارات

```bash
# API — يتطلب قاعدة اختبار وبناء dist
cd apps/api
npm run build
TEST_DATABASE_URL=postgresql://.../mizaj_test npm test

# الواجهة
cd apps/web
npm run typecheck
npm run build

# البوت
python3 -m unittest discover -s tests -v
```

---

## التوثيق

- [فهرس الوثائق](docs/README.md)
- [معمار Mini App](docs/architecture/mini-app.md)
- [عقد الـ API](docs/api/README.md)
- [دليل النشر والتشغيل](docs/operations/deployment.md)
- [دليل بوت تلغرام](docs/telegram-bot.md)
- [ADR-0001: بنية البوت](docs/adr/0001-telegram-bot-stack.md)
- [ADR-0003: بنية Mini App](docs/adr/0003-mini-app-stack.md)
- [ADR-0004: عزل قاعدة التطبيق](docs/adr/0004-app-database-isolation.md)
- [PROJECT.md](PROJECT.md) — الرؤية والنطاق ونموذج البيانات.
- [AGENTS.md](AGENTS.md) — قواعد العمل والمساهمة.

---

## حالة المشروع

**MVP منشور.** البوت يعمل، وواجهة Mini App منشورة على النطاق الرسمي، والـ API متاح عبر HTTPS. التالي: مراجعة بشرية، تكامل البوت مع التطبيق، النسخ الاحتياطي والمراقبة، ثم CI ولوحة الإدارة.

---

## المساهمة

اقرأ [AGENTS.md](AGENTS.md) و[CONTRIBUTING.md](CONTRIBUTING.md) قبل أي تغيير. كل تغيير يمر عبر فرع ثم Pull Request، والدمج Squash فقط. لا تُرفع أسرار إلى المستودع.

---

## الترخيص

لم يُحدد ترخيص بعد. جميع الحقوق محفوظة لمالك المشروع حتى إضافة ملف `LICENSE`.
