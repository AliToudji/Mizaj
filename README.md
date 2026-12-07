# Ali Mizaj — مزاج

> دليل اجتماعي للأعمال والخدمات داخل تلغرام: يكتشف المستخدمون الأنشطة، يقيّمونها، ويتواصلون مع أصحابها.

[![Status](https://img.shields.io/badge/status-pre--MVP-orange)](#حالة-المشروع)
[![Bot](https://img.shields.io/badge/Telegram-%40Mizaj__review__bot-26A5E4)](https://t.me/Mizaj_review_bot)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB)](https://www.python.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1)](https://www.postgresql.org/)

---

## ما هو مزاج؟

مزاج تطبيق تلغرام مصغر (Mini App) لاكتشاف الأعمال والخدمات وتقييمها. الهدف هو منح أصحاب الأعمال الصغيرة حضورًا بسيطًا داخل تلغرام، ومنح المستخدمين طريقة سريعة لاكتشاف الخدمات والثقة بها عبر تقييمات حقيقية.

**الواجهة الأولى المنفذة هي بوت تلغرام** `@Mizaj_review_bot`، ويعمل الآن على السيرفر. واجهة Mini App قيد التخطيط.

---

## الميزات الحالية

- تسجيل تلقائي للمستخدم من بيانات تلغرام (الاسم، اسم المستخدم، اللغة، بريميوم).
- رسالة ترحيب عند أول تفعيل فقط.
- لوحة أزرار كاملة: حسابي، إحصائياتي، أعمالي، مشاركاتي، تقييماتي، حول، وتبديل اللغة.
- إحصائيات: الأعمال، المشاركات، التقييمات المقدمة والمستلمة، المتوسط من 5، وإجمالي المستخدمين.
- حالات الحساب: `active` / `pending` / `banned`.
- واجهة عربية أولًا مع تبديل إنجليزي.
- تحقق خادمي من `initData` الخاص بـ Telegram WebApp عبر HMAC-SHA256.
- API محلي اختياري (`127.0.0.1:8081`) لمسار `/api/session`، معطّل افتراضيًا.

---

## البنية

```text
.
├── bot/                  # بوت تلغرام (Python 3.12 + python-telegram-bot)
│   ├── main.py           # نقطة التشغيل
│   ├── handlers.py       # الأزرار والرسائل
│   ├── repository.py     # استعلامات PostgreSQL
│   ├── initdata.py       # التحقق من initData
│   ├── api.py            # API محلي اختياري
│   └── migrations/       # ترحيلات SQL
├── tests/                # اختبارات unittest
├── deploy/               # systemd unit + installer
├── docs/                 # التوثيق
├── PROJECT.md            # تعريف المشروع والنطاق
└── AGENTS.md             # قواعد العمل للوكلاء
```

---

## تشغيل سريع

```bash
git clone https://github.com/AliToudji/Mizaj.git
cd Mizaj

python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt

cp .env.example .env
# املأ TELEGRAM_BOT_TOKEN وDATABASE_URL محليًا فقط.

python -m bot.main
```

الاختبارات:

```bash
python3 -m unittest discover -s tests -v
```

---

## التوثيق

- [دليل بوت تلغرام](docs/telegram-bot.md) — الأزرار، نموذج البيانات، النشر، والتشغيل.
- [ADR-0001: بنية البوت](docs/adr/0001-telegram-bot-stack.md) — لماذا Python وPostgreSQL.
- [PROJECT.md](PROJECT.md) — الرؤية والنطاق ونموذج البيانات.
- [AGENTS.md](AGENTS.md) — قواعد العمل والمساهمة.
- [docs/README.md](docs/README.md) — فهرس الوثائق.
- [docs/operations/server.md](docs/operations/server.md) — إعداد السيرفر.

---

## حالة المشروع

**Pre-MVP.** البوت يعمل، وقاعدة البيانات أُنشئت، والنشر موثق. التالي: واجهة Mini App، ثم إنشاء الأعمال والبحث والتقييمات من الواجهة.

---

## المساهمة

اقرأ [AGENTS.md](AGENTS.md) و[CONTRIBUTING.md](CONTRIBUTING.md) قبل أي تغيير. كل تغيير يمر عبر فرع ثم Pull Request، والدمج Squash فقط. لا تُرفع أسرار إلى المستودع.

---

## الترخيص

لم يُحدد ترخيص بعد. جميع الحقوق محفوظة لمالك المشروع حتى إضافة ملف `LICENSE`.
