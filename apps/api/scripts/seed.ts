import 'dotenv/config';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const clear = process.argv.includes('--clear');
const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });

if (clear) {
  const result = await pool.query(`delete from businesses where slug like 'demo-%'`);
  console.log(`removed ${result.rowCount ?? 0} demo businesses`);
  await pool.end();
  process.exit(0);
}

const demoBusinesses = [
  {
    kind: 'place',
    name: 'مقهى مزاج',
    slug: 'demo-qahwa-mizaj',
    category: 'مقاهي',
    description: 'مقهى هادئ في قلب طرابلس، قهوة مختصة وجلسات مريحة للعمل واللقاءات.',
    city: 'طرابلس',
    address: 'شارع عمر المختار، طرابلس',
    contacts: { website: 'https://example.com' },
    openingHours: 'يوميًا 8:00 ص — 12:00 م',
  },
  {
    kind: 'place',
    name: 'مطعم الواحة',
    slug: 'demo-matam-waha',
    category: 'مطاعم',
    description: 'مأكولات ليبية وعربية أصيلة، مناسب للعائلات ولطلبات التوصيل.',
    city: 'بنغازي',
    address: 'شارع دبي، بنغازي',
    contacts: { phone: '0910000000' },
    openingHours: 'يوميًا 11:00 ص — 11:00 م',
  },
  {
    kind: 'store',
    name: 'متجر النخبة للإلكترونيات',
    slug: 'demo-store-nokhba',
    category: 'إلكترونيات',
    description: 'هواتف وحواسيب وإكسسوارات أصلية مع ضمان وصيانة.',
    city: 'طرابلس',
    address: 'سوق الجمعة، طرابلس',
    contacts: { phone: '0920000000', website: 'https://example.com' },
    openingHours: 'السبت — الخميس 9:00 ص — 8:00 م',
  },
  {
    kind: 'store',
    name: 'أزياء ليبيا',
    slug: 'demo-fashion-libya',
    category: 'أزياء',
    description: 'ملابس رجالية ونسائية وأطفال بأسعار مناسبة وتشكيلات متجددة.',
    city: 'مصراتة',
    address: 'شارع بنغازي، مصراتة',
    contacts: { whatsapp: '218910000000' },
    openingHours: 'يوميًا 10:00 ص — 10:00 م',
  },
  {
    kind: 'service',
    name: 'صالون لمسة جمال',
    slug: 'demo-spa-lamsa',
    category: 'جمال',
    description: 'خدمات عناية بالشعر والبشرة ومكياج مناسبات، بأدوات معقمة ومواعيد مرنة.',
    city: 'طرابلس',
    address: 'حي الأندلس، طرابلس',
    contacts: { phone: '0940000000' },
    openingHours: 'السبت — الخميس 10:00 ص — 7:00 م',
  },
  {
    kind: 'service',
    name: 'عيادة الشفاء',
    slug: 'demo-clinic-shifa',
    category: 'صحة',
    description: 'عيادة عامة واستشارات طبية، حجز مسبق لتقليل الانتظار.',
    city: 'بنغازي',
    address: 'شارع جمال عبد الناصر، بنغازي',
    contacts: { phone: '0930000000' },
    openingHours: 'الأحد — الخميس 9:00 ص — 5:00 م',
  },
  {
    kind: 'store',
    name: 'مكتبة القلم',
    slug: 'demo-bookshop-qalam',
    category: 'كتب',
    description: 'كتب عربية وأجنبية، قرطاسية ومستلزمات مكتبية للطلاب والمهنيين.',
    city: 'الزاوية',
    address: 'وسط المدينة، الزاوية',
    contacts: { phone: '0950000000' },
    openingHours: 'السبت — الخميس 9:00 ص — 9:00 م',
  },
  {
    kind: 'place',
    name: 'حديقة الأندلس',
    slug: 'demo-park-andalus',
    category: 'حدائق',
    description: 'مساحة خضراء للعائلات والأطفال مع ممرات للمشي وجلسات ظليلة.',
    city: 'طرابلس',
    address: 'حي الأندلس، طرابلس',
    contacts: { website: 'https://example.com' },
    openingHours: 'يوميًا 7:00 ص — 10:00 م',
  },
  {
    kind: 'service',
    name: 'نادي باور للياقة',
    slug: 'demo-gym-power',
    category: 'رياضة',
    description: 'صالة رياضية مجهزة ومدربون متخصصون، برامج لياقة وتغذية.',
    city: 'مصراتة',
    address: 'شارع البحر، مصراتة',
    contacts: { whatsapp: '218920000000' },
    openingHours: 'يوميًا 6:00 ص — 11:00 م',
  },
  {
    kind: 'place',
    name: 'فندق الصحراء',
    slug: 'demo-hotel-sahara',
    category: 'فنادق',
    description: 'إقامة مريحة في سبها مع خدمة إفطار ومواقف سيارات.',
    city: 'سبها',
    address: 'شارع المطار، سبها',
    contacts: { phone: '0960000000', website: 'https://example.com' },
    openingHours: 'استقبال 24 ساعة',
  },
  {
    kind: 'service',
    name: 'صيانة تك فكس',
    slug: 'demo-tech-fix',
    category: 'صيانة',
    description: 'إصلاح هواتف وحواسيب، استبدال شاشات وبطاريات بقطع أصلية.',
    city: 'طرابلس',
    address: 'شارع الزاوية، طرابلس',
    contacts: { phone: '0910000001' },
    openingHours: 'السبت — الخميس 9:00 ص — 7:00 م',
  },
  {
    kind: 'place',
    name: 'حلويات هلا',
    slug: 'demo-sweets-hala',
    category: 'حلويات',
    description: 'حلويات شرقية وغربية طازجة، كيك مناسبات وطلبات خاصة.',
    city: 'بنغازي',
    address: 'شارع القيادة، بنغازي',
    contacts: { whatsapp: '218930000000' },
    openingHours: 'يوميًا 9:00 ص — 11:00 م',
  },
];

let inserted = 0;
for (const business of demoBusinesses) {
  const result = await pool.query(
    `insert into businesses (kind, name, slug, category, description, city, address, contacts, opening_hours)
     values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
     on conflict (slug) do nothing
     returning id`,
    [
      business.kind,
      business.name,
      business.slug,
      business.category,
      business.description,
      business.city,
      business.address,
      JSON.stringify(business.contacts),
      business.openingHours,
    ],
  );
  if (result.rowCount) inserted += 1;
}

console.log(`seed complete: ${inserted} inserted, ${demoBusinesses.length - inserted} already present`);
await pool.end();
