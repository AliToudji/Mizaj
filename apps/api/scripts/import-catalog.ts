import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

/**
 * Import public catalog data for Adrar into `mizaj_app`.
 *
 * Sources:
 *  - OpenStreetMap (ODbL 1.0), raw Overpass extract in data/osm/.
 *  - Wikimedia Commons images for a small curated set of landmarks, with
 *    the license and author kept on every image row.
 *
 * The script is idempotent: businesses are keyed by (source, source_id) and
 * images by (business_id, url). It never deletes rows and never overwrites
 * `status`, `owner_id`, or a business name that was already imported.
 */

type BusinessKind = 'store' | 'place' | 'service';

interface OsmTags {
  [key: string]: string | undefined;
}

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: OsmTags;
}

interface OverpassPayload {
  elements: OsmElement[];
  osm3s?: { copyright?: string };
}

interface Commune {
  ar: string;
  fr: string;
  lat: number;
  lon: number;
}

interface BusinessImage {
  url: string;
  license: string;
  attribution: string;
  caption: string;
}

interface NormalizedBusiness {
  kind: BusinessKind;
  name: string;
  slug: string;
  category: string;
  description: string;
  city: string;
  address: string | null;
  contacts: Record<string, string>;
  openingHours: string | null;
  source: 'osm' | 'wikimedia';
  sourceId: string;
  sourceUrl: string;
  latitude: number;
  longitude: number;
  attribution: string;
  image?: BusinessImage;
  generic: boolean;
}

interface CuratedLandmark {
  name: string;
  kind: BusinessKind;
  category: string;
  city: string;
  description: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  sourceId: string;
  sourceUrl: string;
  attribution: string;
  image?: BusinessImage;
}

const OSM_ATTRIBUTION = '© مساهمو OpenStreetMap — رخصة ODbL 1.0';
const MAX_DISTANCE_KM = 30;

const COMMUNES: Commune[] = [
  { ar: 'أدرار', fr: 'Adrar', lat: 27.873203, lon: -0.2876021 },
  { ar: 'تامست', fr: 'Tamest', lat: 27.4237416, lon: -0.2457959 },
  { ar: 'رقان', fr: 'Reggane', lat: 26.7207267, lon: 0.1751507 },
  { ar: 'إن زغمير', fr: 'In Zghmir', lat: 27.0953952, lon: -0.1155373 },
  { ar: 'تيط', fr: 'Tit', lat: 26.9383021, lon: 1.4910197 },
  { ar: 'قصر قدور', fr: 'Ksar Kaddour', lat: 29.5, lon: 0.3 },
  { ar: 'تسابيت', fr: 'Tsabit', lat: 28.3509683, lon: -0.2161001 },
  { ar: 'زاوية كنتة', fr: 'Zaouiet Kounta', lat: 27.2300419, lon: -0.1933113 },
  { ar: 'أولف', fr: 'Aoulef', lat: 26.9722077, lon: 1.0786817 },
  { ar: 'تيموكتن', fr: 'Timokten', lat: 27.7485105, lon: 1.1845062 },
  { ar: 'تامنطيت', fr: 'Tamentit', lat: 27.7613334, lon: -0.2657533 },
  { ar: 'فنوغيل', fr: 'Fenoughil', lat: 27.6060965, lon: -0.3021104 },
  { ar: 'سالي', fr: 'Sali', lat: 26.9612527, lon: -0.0251553 },
  { ar: 'أكابلي', fr: 'Akabli', lat: 26.7133917, lon: 1.3691963 },
  { ar: 'أولاد أحمد تيمي', fr: 'Ouled Ahmed Timmi', lat: 27.8510411, lon: -0.2812795 },
  { ar: 'بودة', fr: 'Bouda', lat: 28.0051734, lon: -0.4223955 },
  { ar: 'أولاد عيسى', fr: 'Ouled Aissa', lat: 29.4235586, lon: -0.0891357 },
  { ar: 'السبعة', fr: 'Sbaa', lat: 28.2150178, lon: -0.173775 },
  { ar: 'مطارفة', fr: 'Metarfa', lat: 28.5, lon: 0.2 },
  { ar: 'شروين', fr: 'Charouine', lat: 29.0167, lon: 0.2833 },
  { ar: 'تيميمون', fr: 'Timimoun', lat: 29.2639, lon: 0.2306 },
  { ar: 'تينركوك', fr: 'Tinerkouk', lat: 29.7833, lon: 0.4 },
  { ar: 'تالمين', fr: 'Talmine', lat: 29.3062738, lon: -0.5279571 },
  { ar: 'أولاد سعيد', fr: 'Ouled Said', lat: 29.2, lon: 0.3 },
];

const CATEGORY: Record<string, { category: string; kind: BusinessKind }> = {
  supermarket: { category: 'مواد غذائية', kind: 'store' },
  convenience: { category: 'مواد غذائية', kind: 'store' },
  greengrocer: { category: 'خضروات وفواكه', kind: 'store' },
  butcher: { category: 'لحوم', kind: 'store' },
  bakery: { category: 'مخابز', kind: 'store' },
  seafood: { category: 'أسماك', kind: 'store' },
  cheese: { category: 'مواد غذائية', kind: 'store' },
  deli: { category: 'مواد غذائية', kind: 'store' },
  beverages: { category: 'مشروبات', kind: 'store' },
  confectionery: { category: 'حلويات', kind: 'store' },
  pastry: { category: 'حلويات', kind: 'store' },
  mall: { category: 'مراكز تجارية', kind: 'store' },
  department_store: { category: 'مراكز تجارية', kind: 'store' },
  clothes: { category: 'أزياء وألبسة', kind: 'store' },
  shoes: { category: 'أزياء وألبسة', kind: 'store' },
  fabric: { category: 'أقمشة', kind: 'store' },
  sewing: { category: 'خياطة', kind: 'service' },
  tailor: { category: 'خياطة', kind: 'service' },
  mobile_phone: { category: 'هواتف', kind: 'store' },
  electronics: { category: 'إلكترونيات', kind: 'store' },
  computer: { category: 'حاسوب', kind: 'store' },
  hifi: { category: 'إلكترونيات', kind: 'store' },
  hardware: { category: 'أدوات منزلية وبناء', kind: 'store' },
  doityourself: { category: 'أدوات منزلية وبناء', kind: 'store' },
  kitchen: { category: 'أدوات منزلية وبناء', kind: 'store' },
  houseware: { category: 'أدوات منزلية وبناء', kind: 'store' },
  furniture: { category: 'أثاث', kind: 'store' },
  interior_decoration: { category: 'ديكور', kind: 'store' },
  paint: { category: 'دهانات', kind: 'store' },
  flooring: { category: 'أرضيات', kind: 'store' },
  electrical: { category: 'كهرباء', kind: 'store' },
  car: { category: 'سيارات', kind: 'store' },
  car_parts: { category: 'قطع غيار سيارات', kind: 'store' },
  tyres: { category: 'إطارات', kind: 'store' },
  car_repair: { category: 'صيانة سيارات', kind: 'service' },
  car_wash: { category: 'غسيل سيارات', kind: 'service' },
  fuel: { category: 'محطات وقود', kind: 'service' },
  pharmacy: { category: 'صيدليات', kind: 'service' },
  hospital: { category: 'صحة', kind: 'service' },
  clinic: { category: 'صحة', kind: 'service' },
  doctors: { category: 'صحة', kind: 'service' },
  dentist: { category: 'صحة', kind: 'service' },
  veterinary: { category: 'بيطرة', kind: 'service' },
  bank: { category: 'بنوك وتحويل', kind: 'service' },
  bureau_de_change: { category: 'بنوك وتحويل', kind: 'service' },
  insurance: { category: 'تأمينات', kind: 'service' },
  telecommunication: { category: 'اتصالات', kind: 'service' },
  hotel: { category: 'إيواء', kind: 'place' },
  hostel: { category: 'إيواء', kind: 'place' },
  guest_house: { category: 'إيواء', kind: 'place' },
  camp_site: { category: 'إيواء', kind: 'place' },
  restaurant: { category: 'مطاعم', kind: 'place' },
  fast_food: { category: 'مطاعم', kind: 'place' },
  food_court: { category: 'مطاعم', kind: 'place' },
  cafe: { category: 'مقاهي', kind: 'place' },
  attraction: { category: 'معالم سياحية', kind: 'place' },
  museum: { category: 'متاحف', kind: 'place' },
  viewpoint: { category: 'معالم سياحية', kind: 'place' },
  marketplace: { category: 'أسواق', kind: 'place' },
  travel_agent: { category: 'وكالات سفر', kind: 'service' },
  travel_agency: { category: 'وكالات سفر', kind: 'service' },
  estate_agent: { category: 'عقارات', kind: 'service' },
  lawyer: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  accountant: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  notary: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  tax_advisor: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  employment_agency: { category: 'تشغيل', kind: 'service' },
  company: { category: 'شركات وخدمات مهنية', kind: 'service' },
  consulting: { category: 'شركات وخدمات مهنية', kind: 'service' },
  advertising_agency: { category: 'شركات وخدمات مهنية', kind: 'service' },
  architect: { category: 'شركات وخدمات مهنية', kind: 'service' },
  engineer: { category: 'شركات وخدمات مهنية', kind: 'service' },
  it: { category: 'شركات وخدمات مهنية', kind: 'service' },
  financial: { category: 'شركات وخدمات مهنية', kind: 'service' },
  financial_advisor: { category: 'شركات وخدمات مهنية', kind: 'service' },
  driving_school: { category: 'تعليم القيادة', kind: 'service' },
  internet_cafe: { category: 'إنترنت وعمل', kind: 'service' },
  coworking_space: { category: 'إنترنت وعمل', kind: 'service' },
  cinema: { category: 'ترفيه', kind: 'place' },
  theatre: { category: 'ترفيه', kind: 'place' },
  beauty: { category: 'تجميل', kind: 'service' },
  hairdresser: { category: 'تجميل', kind: 'service' },
  books: { category: 'مكتبات وقرطاسية', kind: 'store' },
  stationery: { category: 'مكتبات وقرطاسية', kind: 'store' },
  copyshop: { category: 'مكتبات وقرطاسية', kind: 'service' },
  photo: { category: 'تصوير', kind: 'service' },
  outdoor: { category: 'معدات خارجية', kind: 'store' },
  sports: { category: 'رياضة', kind: 'store' },
  toys: { category: 'ألعاب', kind: 'store' },
  gift: { category: 'هدايا', kind: 'store' },
  jewelry: { category: 'مجوهرات', kind: 'store' },
  watches: { category: 'ساعات', kind: 'store' },
  optician: { category: 'بصريات', kind: 'store' },
  medical_supply: { category: 'مستلزمات طبية', kind: 'store' },
  laundry: { category: 'غسيل ملابس', kind: 'service' },
  dry_cleaning: { category: 'تنظيف', kind: 'service' },
  perfumery: { category: 'عطور', kind: 'store' },
  cosmetics: { category: 'تجميل', kind: 'store' },
  tobacco: { category: 'متاجر', kind: 'store' },
  e_cigarette: { category: 'متاجر', kind: 'store' },
  pet: { category: 'حيوانات أليفة', kind: 'store' },
  trade: { category: 'تجارة', kind: 'store' },
  wholesale: { category: 'بيع بالجملة', kind: 'store' },
  variety_store: { category: 'متاجر متنوعة', kind: 'store' },
  general: { category: 'متاجر', kind: 'store' },
  yes: { category: 'متاجر', kind: 'store' },
  bag: { category: 'حقائب', kind: 'store' },
  music: { category: 'موسيقى', kind: 'store' },
  video_games: { category: 'ألعاب فيديو', kind: 'store' },
  art: { category: 'فنون', kind: 'store' },
  frame: { category: 'إطارات', kind: 'store' },
};

const SKIP_SHOPS = new Set([
  'alcohol',
  'cannabis',
  'funeral_directors',
  'religion',
  'money_lender',
  'pawnbroker',
  'vacant',
  'charity',
  'political_party',
  'adult',
  'erotic',
  'weapons',
  'pyrotechnics',
]);

const AMENITY_CATEGORY: Record<string, { category: string; kind: BusinessKind } | null> = {
  restaurant: { category: 'مطاعم', kind: 'place' },
  cafe: { category: 'مقاهي', kind: 'place' },
  fast_food: { category: 'مطاعم', kind: 'place' },
  food_court: { category: 'مطاعم', kind: 'place' },
  pharmacy: { category: 'صيدليات', kind: 'service' },
  bank: { category: 'بنوك وتحويل', kind: 'service' },
  fuel: { category: 'محطات وقود', kind: 'service' },
  marketplace: { category: 'أسواق', kind: 'place' },
  hospital: { category: 'صحة', kind: 'service' },
  clinic: { category: 'صحة', kind: 'service' },
  doctors: { category: 'صحة', kind: 'service' },
  dentist: { category: 'صحة', kind: 'service' },
  veterinary: { category: 'بيطرة', kind: 'service' },
  car_wash: { category: 'غسيل سيارات', kind: 'service' },
  car_repair: { category: 'صيانة سيارات', kind: 'service' },
  bureau_de_change: { category: 'بنوك وتحويل', kind: 'service' },
  internet_cafe: { category: 'إنترنت وعمل', kind: 'service' },
  coworking_space: { category: 'إنترنت وعمل', kind: 'service' },
  driving_school: { category: 'تعليم القيادة', kind: 'service' },
  cinema: { category: 'ترفيه', kind: 'place' },
  theatre: { category: 'ترفيه', kind: 'place' },
  atm: null,
  post_office: null,
  police: null,
  townhall: null,
  courthouse: null,
  school: null,
  college: null,
  university: null,
  kindergarten: null,
  place_of_worship: null,
  bus_station: null,
  taxi: null,
  parking: null,
};

const TOURISM_CATEGORY: Record<string, { category: string; kind: BusinessKind } | null> = {
  hotel: { category: 'إيواء', kind: 'place' },
  hostel: { category: 'إيواء', kind: 'place' },
  guest_house: { category: 'إيواء', kind: 'place' },
  // Most camp_site entries in the Adrar extract are company base camps or
  // mis-tagged businesses, so keep only curated landmarks instead.
  camp_site: null,
  attraction: { category: 'معالم سياحية', kind: 'place' },
  museum: { category: 'متاحف', kind: 'place' },
  viewpoint: { category: 'معالم سياحية', kind: 'place' },
  picnic_site: null,
  information: null,
};

const OFFICE_CATEGORY: Record<string, { category: string; kind: BusinessKind } | null> = {
  insurance: { category: 'تأمينات', kind: 'service' },
  telecommunication: { category: 'اتصالات', kind: 'service' },
  travel_agent: { category: 'وكالات سفر', kind: 'service' },
  travel_agency: { category: 'وكالات سفر', kind: 'service' },
  estate_agent: { category: 'عقارات', kind: 'service' },
  lawyer: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  accountant: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  notary: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  tax_advisor: { category: 'خدمات قانونية ومحاسبية', kind: 'service' },
  employment_agency: { category: 'تشغيل', kind: 'service' },
  company: { category: 'شركات وخدمات مهنية', kind: 'service' },
  consulting: { category: 'شركات وخدمات مهنية', kind: 'service' },
  advertising_agency: { category: 'شركات وخدمات مهنية', kind: 'service' },
  architect: { category: 'شركات وخدمات مهنية', kind: 'service' },
  engineer: { category: 'شركات وخدمات مهنية', kind: 'service' },
  it: { category: 'شركات وخدمات مهنية', kind: 'service' },
  financial: { category: 'شركات وخدمات مهنية', kind: 'service' },
  financial_advisor: { category: 'شركات وخدمات مهنية', kind: 'service' },
  government: null,
  diplomatic: null,
  administrative: null,
  religion: null,
  association: null,
  ngo: null,
  political_party: null,
  research: null,
  educational_institution: null,
  water_utility: null,
  energy_supplier: null,
  forestry: null,
};

const GENERIC_NAMES = new Set([
  'lavage auto',
  'محطة الوقود',
  'محطة خدمات للسيارات',
  'مواد غذائية عامة',
  'مواد غذائية بالجملة و التجزئة',
  'عيادة طبية',
  'clinic dentaire',
  'clinique dentaire',
  'pharmacie étatique',
  'pharmacie eph الجنوب',
  'محطة غسل وتشحيم السيارات',
]);

const SKIP_NAME_PATTERNS: RegExp[] = [
  /^atm$/i,
  /^gab$/i,
  /^dab$/i,
  /قباضة الضرائب/,
  /^مديرية/,
  /^بلدية/,
  /^ولاية/,
  /محكمة/,
  /palais de justice/i,
  /^sonelgaz$/i,
  /^اتجاه الغابة$/,
  /^direction des/i,
  /bureau de main/i,
  /^بيت الشباب$/,
  /maison de jeunes/i,
  /maison des jeunes/i,
  /^شارع تجاري$/,
  /^local commercial/i,
  /^مرقد/,
  /^قاعة علاج/,
  /^قاعة متعددة الخدمات/,
  /^ملعب/,
  /^المسرح البلدي$/,
  /السينما القديمة/,
  /^base de vie/i,
  /^قاعدة حياة/,
  /^مستثمرة/,
];

function normalizeArabic(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const radius = 6371;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(a));
}

function pickName(tags: OsmTags): string {
  const candidates = [tags['name:ar'], tags.name, tags['name:fr'], tags['name:en']];
  for (const raw of candidates) {
    if (!raw) continue;
    const parts = raw
      .normalize('NFKC')
      .split(';')
      .map((part) => part.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (parts.length === 0) continue;
    return parts.find((part) => /[\u0600-\u06FF]/.test(part)) ?? parts[0];
  }
  return '';
}

function classify(tags: OsmTags): { category: string; kind: BusinessKind } | null {
  if (tags.shop) {
    if (SKIP_SHOPS.has(tags.shop)) return null;
    return CATEGORY[tags.shop] ?? { category: 'متاجر', kind: 'store' };
  }
  if (tags.amenity) {
    const rule = AMENITY_CATEGORY[tags.amenity];
    if (rule === null) return null;
    if (rule) return rule;
    return null;
  }
  if (tags.tourism) {
    const rule = TOURISM_CATEGORY[tags.tourism];
    if (rule === null) return null;
    if (rule) return rule;
    return null;
  }
  if (tags.office) {
    const rule = OFFICE_CATEGORY[tags.office];
    if (rule === null) return null;
    if (rule) return rule;
    return null;
  }
  if (tags.craft) return { category: 'حرف وصناعات', kind: 'service' };
  if (tags.healthcare === 'veterinary') return { category: 'بيطرة', kind: 'service' };
  if (tags.healthcare) return { category: 'صحة', kind: 'service' };
  return null;
}

function normalizePhone(value: string): string {
  return value.replace(/^tel:/i, '').replace(/\s+/g, ' ').trim();
}

function normalizeUrl(value: string, fallbackHost?: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) return `https://${trimmed}`;
  if (fallbackHost) {
    return `${fallbackHost}${trimmed.replace(/^\/+/, '')}`;
  }
  return trimmed;
}

function buildContacts(tags: OsmTags): Record<string, string> {
  const contacts: Record<string, string> = {};
  const phone = tags.phone ?? tags['contact:phone'];
  if (phone) contacts.phone = normalizePhone(phone);
  const website = tags.website ?? tags['contact:website'];
  if (website) contacts.website = normalizeUrl(website);
  const email = tags.email ?? tags['contact:email'];
  if (email) contacts.email = email.trim().toLowerCase();
  const facebook = tags['contact:facebook'];
  if (facebook) contacts.facebook = normalizeUrl(facebook, 'https://facebook.com/');
  const instagram = tags['contact:instagram'];
  if (instagram) contacts.instagram = normalizeUrl(instagram, 'https://instagram.com/');
  const whatsapp = tags['contact:whatsapp'];
  if (whatsapp) contacts.whatsapp = normalizePhone(whatsapp);
  return contacts;
}

function buildAddress(tags: OsmTags): string | null {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:place']]
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => part.trim());
  return parts.length > 0 ? parts.join('، ') : null;
}

function nearestCommune(lat: number, lon: number): { commune: Commune; distance: number } {
  let best = COMMUNES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const commune of COMMUNES) {
    const distance = haversineKm(lat, lon, commune.lat, commune.lon);
    if (distance < bestDistance) {
      best = commune;
      bestDistance = distance;
    }
  }
  return { commune: best, distance: bestDistance };
}

function richness(business: NormalizedBusiness): number {
  let score = 0;
  if (business.contacts.phone) score += 3;
  if (business.contacts.website) score += 2;
  if (business.contacts.email) score += 2;
  if (business.contacts.facebook || business.contacts.instagram) score += 1;
  if (business.openingHours) score += 2;
  if (business.address) score += 1;
  return score;
}

function dedupe(businesses: NormalizedBusiness[]): NormalizedBusiness[] {
  const groups = new Map<string, NormalizedBusiness[]>();
  for (const business of businesses) {
    const key = `${normalizeArabic(business.name)}|${business.city}`;
    const group = groups.get(key);
    if (group) group.push(business);
    else groups.set(key, [business]);
  }

  const result: NormalizedBusiness[] = [];
  for (const group of groups.values()) {
    if (group.some((item) => item.generic)) {
      result.push([...group].sort((a, b) => richness(b) - richness(a))[0]);
      continue;
    }

    const clusters: NormalizedBusiness[][] = [];
    for (const item of group) {
      const cluster = clusters.find(
        (candidate) =>
          haversineKm(
            candidate[0].latitude,
            candidate[0].longitude,
            item.latitude,
            item.longitude,
          ) < 0.3,
      );
      if (cluster) cluster.push(item);
      else clusters.push([item]);
    }

    for (const cluster of clusters) {
      const best = [...cluster].sort((a, b) => richness(b) - richness(a))[0];
      for (const other of cluster) {
        for (const [key, value] of Object.entries(other.contacts)) {
          if (!best.contacts[key]) best.contacts[key] = value;
        }
        if (!best.openingHours && other.openingHours) {
          best.openingHours = other.openingHours;
        }
      }
      result.push(best);
    }
  }
  return result;
}

function nameTokens(value: string): string[] {
  return normalizeArabic(value)
    .split(' ')
    .filter((token) => token.length > 1);
}

function isNameSubset(a: string, b: string): boolean {
  const aTokens = nameTokens(a);
  const bTokens = nameTokens(b);
  const [small, large] = aTokens.length <= bTokens.length
    ? [aTokens, bTokens]
    : [bTokens, aTokens];
  if (small.length < 2 || small.length === large.length) return false;
  const largeSet = new Set(large);
  return small.every((token) => largeSet.has(token));
}

function mergeNearDuplicates(businesses: NormalizedBusiness[]): NormalizedBusiness[] {
  const result: NormalizedBusiness[] = [];
  for (const business of businesses) {
    const match = result.find(
      (candidate) =>
        candidate.city === business.city &&
        candidate.kind === business.kind &&
        candidate.category === business.category &&
        haversineKm(
          candidate.latitude,
          candidate.longitude,
          business.latitude,
          business.longitude,
        ) < 0.3 &&
        (isNameSubset(candidate.name, business.name) ||
          isNameSubset(business.name, candidate.name)),
    );
    if (!match) {
      result.push(business);
      continue;
    }
    const [best, other] = richness(business) > richness(match)
      ? [business, match]
      : [match, business];
    for (const [key, value] of Object.entries(other.contacts)) {
      if (!best.contacts[key]) best.contacts[key] = value;
    }
    if (!best.openingHours && other.openingHours) best.openingHours = other.openingHours;
    if (!best.address && other.address) best.address = other.address;
    if (best !== match) {
      const index = result.indexOf(match);
      result[index] = best;
    }
  }
  return result;
}

function readCoordinate(element: OsmElement): { lat: number; lon: number } | null {
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  return { lat, lon };
}

function slugFor(source: string, sourceId: string): string {
  if (source === 'osm') {
    return `osm-${sourceId.replace('/', '-')}`;
  }
  const hash = createHash('sha1').update(sourceId).digest('hex').slice(0, 12);
  return `commons-${hash}`;
}

function buildOsmBusinesses(
  elements: OsmElement[],
  skipped: Map<string, number>,
): NormalizedBusiness[] {
  const candidates: NormalizedBusiness[] = [];

  for (const element of elements) {
    const tags = element.tags ?? {};
    const name = pickName(tags);
    if (!name) {
      skipped.set('no name', (skipped.get('no name') ?? 0) + 1);
      continue;
    }
    if (SKIP_NAME_PATTERNS.some((pattern) => pattern.test(name))) {
      skipped.set('excluded name', (skipped.get('excluded name') ?? 0) + 1);
      continue;
    }
    const rule = classify(tags);
    if (!rule) {
      skipped.set('excluded category', (skipped.get('excluded category') ?? 0) + 1);
      continue;
    }
    const coordinates = readCoordinate(element);
    if (!coordinates) {
      skipped.set('no coordinates', (skipped.get('no coordinates') ?? 0) + 1);
      continue;
    }
    const nearest = nearestCommune(coordinates.lat, coordinates.lon);
    if (nearest.distance > MAX_DISTANCE_KM) {
      skipped.set('too far from a commune', (skipped.get('too far from a commune') ?? 0) + 1);
      continue;
    }

    const generic = GENERIC_NAMES.has(name.toLowerCase());
    const displayName = generic ? `${name} — ${nearest.commune.ar}` : name;
    const sourceId = `${element.type}/${element.id}`;
    const sourceUrl = `https://www.openstreetmap.org/${sourceId}`;

    candidates.push({
      kind: rule.kind,
      name: displayName,
      slug: slugFor('osm', sourceId),
      category: rule.category,
      description: `${rule.category} في ${nearest.commune.ar}. بيانات مفتوحة من OpenStreetMap.`,
      city: nearest.commune.ar,
      address: buildAddress(tags),
      contacts: buildContacts(tags),
      openingHours: tags.opening_hours?.trim() || null,
      source: 'osm',
      sourceId,
      sourceUrl,
      latitude: coordinates.lat,
      longitude: coordinates.lon,
      attribution: OSM_ATTRIBUTION,
      generic,
    });
  }

  const deduped = mergeNearDuplicates(dedupe(candidates));
  skipped.set('duplicates merged', candidates.length - deduped.length);
  return deduped.sort(
    (a, b) => a.city.localeCompare(b.city, 'ar') || a.name.localeCompare(b.name, 'ar'),
  );
}

function buildLandmarks(landmarks: CuratedLandmark[]): NormalizedBusiness[] {
  return landmarks.map((landmark) => ({
    kind: landmark.kind,
    name: landmark.name,
    slug: slugFor('wikimedia', landmark.sourceId),
    category: landmark.category,
    description: landmark.description,
    city: landmark.city,
    address: landmark.address ?? null,
    contacts: {},
    openingHours: null,
    source: 'wikimedia',
    sourceId: landmark.sourceId,
    sourceUrl: landmark.sourceUrl,
    latitude: landmark.latitude,
    longitude: landmark.longitude,
    attribution: landmark.attribution,
    image: landmark.image,
    generic: false,
  }));
}

async function readJson<T>(relativePath: string): Promise<T> {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const raw = await readFile(fullPath, 'utf8');
  return JSON.parse(raw) as T;
}

async function upsertBusiness(
  client: pg.PoolClient,
  business: NormalizedBusiness,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `insert into businesses (
       owner_id, kind, name, slug, category, description, city, address, contacts,
       opening_hours, status, source, source_id, source_url, latitude, longitude, attribution
     ) values (
       null, $1, $2, $3, $4, $5, $6, $7, $8::jsonb,
       $9, 'published', $10, $11, $12, $13, $14, $15
     )
     on conflict (source, source_id) where source_id is not null
     do update set
       kind = excluded.kind,
       name = excluded.name,
       category = excluded.category,
       description = excluded.description,
       city = excluded.city,
       address = excluded.address,
       contacts = excluded.contacts,
       opening_hours = excluded.opening_hours,
       source_url = excluded.source_url,
       latitude = excluded.latitude,
       longitude = excluded.longitude,
       attribution = excluded.attribution,
       updated_at = now()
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
      business.source,
      business.sourceId,
      business.sourceUrl,
      business.latitude,
      business.longitude,
      business.attribution,
    ],
  );
  return result.rows[0].id;
}

async function upsertImage(
  client: pg.PoolClient,
  businessId: string,
  image: BusinessImage,
): Promise<void> {
  await client.query(
    `insert into business_images (
       business_id, url, source, license, attribution, caption, is_cover, sort_order
     ) values ($1, $2, 'wikimedia', $3, $4, $5, true, 0)
     on conflict (business_id, url) do update set
       license = excluded.license,
       attribution = excluded.attribution,
       caption = excluded.caption,
       is_cover = true`,
    [businessId, image.url, image.license, image.attribution, image.caption],
  );
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const dump = process.argv.includes('--dump');
  const payload = await readJson<OverpassPayload>('data/osm/adrar-overpass.json');
  const landmarks = await readJson<CuratedLandmark[]>('data/wikimedia/landmarks.json');

  const skipped = new Map<string, number>();
  const osmBusinesses = buildOsmBusinesses(payload.elements, skipped);
  const landmarkBusinesses = buildLandmarks(landmarks);
  const businesses = [...osmBusinesses, ...landmarkBusinesses];

  console.log('Catalog import');
  console.log(`  OSM elements: ${payload.elements.length}`);
  console.log(`  OSM businesses kept: ${osmBusinesses.length}`);
  console.log(`  curated landmarks: ${landmarkBusinesses.length}`);
  console.log(`  total businesses: ${businesses.length}`);
  console.log(`  with images: ${businesses.filter((item) => item.image).length}`);
  for (const [reason, count] of [...skipped.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  skipped (${reason}): ${count}`);
  }
  const byCity = new Map<string, number>();
  for (const business of businesses) {
    byCity.set(business.city, (byCity.get(business.city) ?? 0) + 1);
  }
  console.log('  by city:');
  for (const [city, count] of [...byCity.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`    ${city}: ${count}`);
  }
  if (dump) {
    for (const business of businesses) {
      const phone = business.contacts.phone ? ` | ${business.contacts.phone}` : '';
      console.log(
        `  ${business.name} | ${business.category} | ${business.city} | ${business.source}${phone}`,
      );
    }
  } else {
    console.log('  sample:');
    for (const business of businesses.slice(0, 5)) {
      console.log(
        `    ${business.name} | ${business.category} | ${business.city} | ${business.source}`,
      );
    }
  }

  if (dryRun) {
    console.log('Dry run: no database changes were made.');
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  let imported = 0;
  let images = 0;
  try {
    await client.query('BEGIN');
    for (const business of businesses) {
      const id = await upsertBusiness(client, business);
      imported += 1;
      if (business.image) {
        await upsertImage(client, id, business.image);
        images += 1;
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }

  console.log(`Imported ${imported} businesses and ${images} images.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
