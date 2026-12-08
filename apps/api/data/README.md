# بيانات الكتالوج العامة

هذا المجلد يحتوي على المصادر الخام التي يستخدمها
`apps/api/scripts/import-catalog.ts` لملء كتالوج أدرار في قاعدة `mizaj_app`.

## OpenStreetMap

- الملف: `osm/adrar-overpass.json`
- المصدر: <https://www.openstreetmap.org>
- الترخيص: [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- تاريخ الاستخراج: 2026-12-07
- النطاق: علاقة ولاية أدرار `3601258650` (الحدود الإدارية الحالية بعد فصل
  ولاية تيميمون سنة 2019).

استعلام Overpass تقريبي لإعادة التوليد:

```overpassql
[out:json][timeout:180];
area(3601258650)->.a;
(
  nwr(area.a)["shop"];
  nwr(area.a)["amenity"~"^(restaurant|cafe|fast_food|food_court|pharmacy|bank|fuel|marketplace|hospital|clinic|doctors|dentist|veterinary|car_wash|car_repair|bureau_de_change|internet_cafe|coworking_space|driving_school|cinema|theatre)$"];
  nwr(area.a)["tourism"~"^(hotel|hostel|guest_house|camp_site|attraction|museum|viewpoint)$"];
  nwr(area.a)["office"];
  nwr(area.a)["craft"];
  nwr(area.a)["healthcare"];
);
out center tags;
```

ملاحظات:

- بيانات OSM لا تحتوي على صور للمحلات (`image` و`wikimedia_commons` غير
  مستخدمين في هذا الاستخراج).
- الهواتف والمواقع وساعات العمل هي كما رسمها المتطوعون، وقد تكون قديمة أو
  ناقصة. لا تُعدّ تحققًا ميدانيًا من صاحب النشاط.
- الاستيراد لا يحذف أي صف، ويستخدم `(source, source_id)` لمنع التكرار.

## ويكيميديا كومنز

- الملف: `wikimedia/landmarks.json`
- المصدر: <https://commons.wikimedia.org>
- يحتوي على خمسة معالم من أدرار مع صورة حقيقية لكل معلم، وترخيص الصورة
  واسم المصور ورابط صفحة الملف.
- الصور تُعرض من رابط `Special:FilePath` مع تحديد العرض 1280 بكسل، وتُحفظ
  بيانات الإسناد في `business_images.license` و`attribution`.
- لا تُستخدم صور المدينة كصور مضللة للمحلات. أي صورة لمحل يجب أن يرفعها
  صاحب النشاط أو تكون مرخّصة وتخص المحل نفسه.

## التشغيل

```bash
cd apps/api
npm run build
node dist/scripts/import-catalog.js --dry-run
node dist/scripts/import-catalog.js
```

يتطلب `DATABASE_URL` لقاعدة `mizaj_app` بعد تطبيق `migrations/002_catalog.sql` و`migrations/003_users_updated_at.sql`.
