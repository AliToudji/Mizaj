# دليل النشر والتشغيل

> **البيئة:** سيرفر Ubuntu 24.04 + Cloudflare (خطة مجانية).
> **آخر تحديث:** 2026-12-08

---

## 1. المكوّنات

| المكوّن | المكان | العنوان |
| --- | --- | --- |
| الواجهة | Cloudflare Pages — مشروع `mizaj` | `https://mizaj.asynctric.cc.cd` |
| الـ API | systemd على السيرفر | `https://mizaj-api.asynctric.cc.cd` |
| النفق | `cloudflared` على السيرفر | Tunnel `asynctric-vps` |
| قاعدة البيانات | PostgreSQL 16 محلي | `mizaj_app` على `127.0.0.1:5432` |
| البوت | خدمة `mizaj-bot.service` | `@Mizaj_review_bot` |

> قاعدة البوت `mizaj` منفصلة تمامًا عن قاعدة التطبيق `mizaj_app`. لا تعدّل جداول البوت أو بياناته.

---

## 2. الإعداد المحلي

### المتطلبات

- Node.js 22+
- PostgreSQL 16 يعمل محليًا
- npm 10+

### الخطوات

```bash
# 1) اعتماديات الـ API
cd apps/api
npm install

# 2) البيئة
cp ../../.env.example ../../.env
# املأ DATABASE_URL وTELEGRAM_BOT_TOKEN وJWT_SECRET محليًا

# 3) الترحيلات والبيانات التجريبية
set -a && . ../../.env && set +a
npm run build
node dist/scripts/migrate.js
node dist/scripts/seed.js

# 4) تشغيل الـ API
npm run dev

# 5) الواجهة (نافذة أخرى)
cd ../web
npm install
VITE_API_URL=http://127.0.0.1:8787 npm run dev
```

الواجهة على `http://localhost:5173`، والـ API على `http://127.0.0.1:8787`.

### أوامر مفيدة

```bash
cd apps/api
npm run typecheck
npm run build
npm test                 # يتطلب TEST_DATABASE_URL
node dist/scripts/seed.js --clear
```

---

## 3. متغيرات بيئة الـ API

تُحفظ على السيرفر في `/etc/mizaj/api.env` بصلاحيات `600`، وتُقرأ عبر `EnvironmentFile` في systemd.

| المتغير | الوصف |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `127.0.0.1` |
| `PORT` | `8787` |
| `DATABASE_URL` | اتصال PostgreSQL بقاعدة `mizaj_app` |
| `TELEGRAM_BOT_TOKEN` | توكن البوت — سري |
| `JWT_SECRET` | مفتاح توقيع الجلسات — سري |
| `CORS_ORIGINS` | `https://mizaj.asynctric.cc.cd` |
| `AUTH_MAX_AGE_SECONDS` | `86400` |
| `LOG_LEVEL` | `info` |
| `UPLOAD_DIR` | `/opt/mizaj/api/uploads` — صور أصحاب الأنشطة |
| `MAX_UPLOAD_MB` | `5` — الحد بعد ضغط الصورة في المتصفح |

> لا تُرفع هذه القيم إلى Git، ولا تُطبع في السجلات أو المحادثات.

---

## 4. نشر الـ API

### المسارات

```text
/opt/mizaj/api/            # الكود والبناء والاعتماديات
/opt/mizaj/api/uploads/    # الصور المرفوعة (خارج Git، يملكها mizaj)
/etc/mizaj/api.env         # الأسرار (600)
/etc/systemd/system/mizaj-api.service
```

### خطوات النشر

```bash
# من جهاز التطوير: بناء ورفع
cd apps/api
npm run build
tar --exclude=node_modules --exclude=.env -czf - . \
  | ssh vps 'tar -xzf - -C /opt/mizaj/api'

# على السيرفر
cd /opt/mizaj/api
mkdir -p uploads
chown -R mizaj:mizaj /opt/mizaj/api
npm ci --omit=dev
systemctl restart mizaj-api
```

### الترحيلات

```bash
cd /opt/mizaj/api
set -a && . /etc/mizaj/api.env && set +a
node dist/scripts/migrate.js
```

### كتالوج أدرار

- `migrations/002_catalog.sql` يضيف حقول المصدر والإحداثيات والترخيص وجدول `business_images`.
- `migrations/003_users_updated_at.sql` يصلح عمود `users.updated_at` المفقود؛ بدونه يفشل كل تسجيل دخول من تلغرام بـ500.
- `migrations/004_geo_engagement.sql` يضيف المشاهدات وحقول الخريطة.
- `migrations/005_social_media.sql` يضيف `follows` و`activities` وحقول `match_type`/`source_url`/`uploaded_by` للصور.

بعد الترحيل، املأ صور Wikimedia الناقصة (السكربت idempotent ويحفظ الترخيص والإسناد):

```bash
cd /opt/mizaj/api
node dist/scripts/fetch-commons-images.js --dry-run
node dist/scripts/fetch-commons-images.js --name="مسجد عبد القادر الجيلاني" --dry-run
node dist/scripts/fetch-commons-images.js --limit=200 --max-per-business=3
```

- السكربت يجمع نتائج GeoSearch مع بحث الاسم/المدينة؛ البحث النصي ضروري لأن كثيرًا من
  صور Commons لا تحمل قالب موقع جغرافي. استخدم `--name` لاختبار نشاط واحد و`--debug`
  لعرض المرشحين وأسباب الاستبعاد قبل التشغيل الشامل.
- السكربت يضيف فقط الصور المطابقة `exact`/`nearby` ولا يضيف صورًا توضيحية جديدة،
  ولا يعيد استخدام الصورة نفسها لأكثر من نشاط في التشغيل الواحد.
- التغطية في الجنوب الجزائري محدودة؛ النشاط الذي لا توجد له صورة مطابقة يبقى بلا صورة.
- المستورد idempotent ويعتمد `(source, source_id)`، ويمكن تشغيله أكثر من مرة بأمان:

```bash
cd /opt/mizaj/api
node dist/scripts/import-catalog.js --dry-run
node dist/scripts/import-catalog.js
```

- بيانات OSM بترخيص ODbL 1.0، وصور المعالم من Wikimedia Commons مع حفظ الترخيص والإسناد في `business_images`.
- البوت يقرأ الكتالوج من `mizaj_app` عبر `CATALOG_DATABASE_URL`، ولا يكتب في قاعدة المجتمع `mizaj`.

### التحقق

```bash
systemctl status mizaj-api --no-pager
curl -fsS http://127.0.0.1:8787/health
journalctl -u mizaj-api -n 50 --no-pager
```

### الوحدة (systemd)

```ini
[Unit]
Description=Ali Mizaj Mini App API
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=mizaj
Group=mizaj
WorkingDirectory=/opt/mizaj/api
EnvironmentFile=/etc/mizaj/api.env
ExecStart=/usr/bin/node dist/src/index.js
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/opt/mizaj/api/uploads
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

---

## 5. النفق وDNS

يستخدم `cloudflared` نفقًا بالتوكن، لذا تُدار قواعد ingress عبر Cloudflare API (وليست في ملف محلي).

### إعداد ingress

```text
vps.asynctric.cc.cd      → http://localhost:80
ssh.asynctric.cc.cd      → ssh://localhost:22
mizaj-api.asynctric.cc.cd → http://127.0.0.1:8787
*                        → http_status:404
```

### DNS

| النوع | الاسم | القيمة | Proxied |
| --- | --- | --- | --- |
| CNAME | `mizaj-api` | `<tunnel-id>.cfargotunnel.com` | نعم |
| CNAME | `mizaj` | نطاق مشروع Pages الداخلي (من لوحة Cloudflare) | نعم |

> **لماذا `mizaj-api` وليس `api.mizaj`؟**
> شهادة Universal SSL المجانية تغطي `asynctric.cc.cd` و`*.asynctric.cc.cd` فقط. النطاق `api.mizaj.asynctric.cc.cd` من المستوى الثاني ولا تشمله الشهادة المجانية، لذا استُخدم نطاق من مستوى أول.

### التحقق

```bash
curl -fsS https://mizaj-api.asynctric.cc.cd/health
```

---

## 6. نشر الواجهة

### البناء

```bash
cd apps/web
npm ci
VITE_API_URL=https://mizaj-api.asynctric.cc.cd npm run build
```

> `VITE_API_URL` يُثبَّت وقت البناء. إذا نُشرت الواجهة دون إعادة بناء بعد تغيير عنوان الـ API، ستتصل بالعنوان القديم.

### النشر إلى Pages

```bash
npx wrangler pages deploy apps/web/dist \
  --project-name mizaj \
  --branch main \
  --commit-dirty=true
```

- المشروع `mizaj` أُنشئ بوضع Pages التقليدي (`--force` مرة واحدة فقط عند الإنشاء).
- `public/_redirects` يحتوي `/* /index.html 200` لدعم SPA.
- الرابط العام هو `https://mizaj.asynctric.cc.cd` فقط؛ نطاق `*.pages.dev` داخلي ويُحوَّل تلقائيًا إلى النطاق الرسمي.

### التحقق

```bash
curl -fsS https://mizaj.asynctric.cc.cd/ | head
curl -fsS https://mizaj.asynctric.cc.cd/stores | head
```

---

## 7. الاختبارات

```bash
# API — وحدة وتكامل
cd apps/api
TEST_DATABASE_URL=postgresql://.../mizaj_test npm test

# أنواع الواجهة والبناء
cd apps/web
npm run typecheck
npm run build
```

تُشغّل اختبارات التكامل على قاعدة `mizaj_test` فقط، ولا تلمس بيانات الإنتاج.

---

## 8. التراجع (Rollback)

### الـ API

```bash
cd /opt/mizaj/api
git_commit=...   # أو أعد نسخة dist السابقة
systemctl restart mizaj-api
```

### الواجهة

من Cloudflare Pages: اختر النشر السابق واضغط **Rollback to this deployment**.

### قاعدة البيانات

- لا تحذف الجداول يدويًا في الإنتاج.
- استخدم ترحيلًا جديدًا (`migrations/00X_...sql`) لأي تغيير.
- خذ نسخة احتياطية قبل الترحيلات الكبيرة:

```bash
pg_dump "$DATABASE_URL" -Fc -f /root/mizaj_app-$(date +%F).dump
```

---

## 9. المراقبة والصيانة

```bash
# حالة الخدمات
systemctl status mizaj-api postgresql cloudflared mizaj-bot --no-pager

# السجلات
journalctl -u mizaj-api -f
journalctl -u cloudflared -n 50 --no-pager

# الاتصالات والمنافذ
ss -ltnp | grep -E ':(8787|5432)'

# مساحة القرص والذاكرة
df -h /
free -h
```

### مهام دورية مقترحة

- نسخة احتياطية يومية من `mizaj_app` والاحتفاظ بـ 7 أيام.
- مراجعة أخطاء `mizaj-api` أسبوعيًا.
- تدوير `JWT_SECRET` عند الاشتباه في تسريب (يُبطل الجلسات الحالية).
- تحديث الاعتماديات بأمان واختبارها قبل النشر.

---

## 10. الأمان

- الـ API يستمع على `127.0.0.1` فقط؛ لا تفتح 8787 للخارج.
- PostgreSQL محلي فقط.
- الأسرار في `/etc/mizaj/api.env` و`/root/.mizaj-db.env` بصلاحيات `600`.
- لا تُسجَّل `initData` أو رؤوس Authorization.
- لا تُخزَّن صور المستخدمين؛ يُحفظ رابط `photo_url` فقط.
- عند اكتشاف تسريب: أوقف الخدمة، دوّر المفتاح من المصدر، وحدّث ملف البيئة.
