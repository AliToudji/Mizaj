import 'dotenv/config';
import pg from 'pg';

/**
 * Enrich the catalog with real, openly licensed photos from Wikimedia Commons.
 *
 * Strategy per business:
 *  1. Ask Commons for files geolocated within `--radius` of the business.
 *  2. Also search file titles/descriptions by the business name + city, because
 *     many relevant photos are not indexed by GeoSearch.
 *  3. Score candidates by name match, category vocabulary, distance, and quality.
 *  4. Store up to `--max-per-business` photos with license, author, file page URL,
 *     and a transparent `match_type` (`exact` / `nearby` / `category` / `upload`).
 *
 * The script is idempotent: images are keyed by (business_id, url), existing
 * cover flags are never replaced, and no row is deleted.
 *
 * Usage:
 *   npm run images:fetch -- --dry-run --limit=20
 *   npm run images:fetch -- --name="مسجد عبد القادر الجيلاني" --dry-run
 *   npm run images:fetch -- --city=أدرار --max-per-business=3
 *   npm run images:fetch -- --all --limit=500
 */

interface BusinessRow {
  id: string;
  name: string;
  kind: 'store' | 'place' | 'service';
  category: string;
  city: string | null;
  latitude: number;
  longitude: number;
  image_count: number;
  max_sort: number;
  has_cover: boolean;
}

interface CommonsCandidate {
  title: string;
  url: string;
  pageUrl: string;
  width: number;
  height: number;
  mime: string;
  license: string;
  artist: string;
  description: string;
  categories: string;
  latitude: number | null;
  longitude: number | null;
  distanceMeters: number | null;
}

interface ScoredCandidate extends CommonsCandidate {
  score: number;
  nameMatched: boolean;
  exactName: boolean;
  topicMatched: boolean;
}

interface CommonsPage {
  title: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: Record<string, { value?: unknown }>;
  }>;
}

interface CommonsResponse {
  query?: { pages?: CommonsPage[] };
}

const USER_AGENT =
  process.env.COMMONS_USER_AGENT ??
  'MizajCatalogBot/1.0 (https://mizaj.asynctric.cc.cd; catalog photos)';
const ALLOWED_LICENSE =
  /^(cc0|public domain|pd-|no restrictions|cc by(?:-sa)? \d)/i;
const BLOCKED_TITLE =
  /(?:^|[\s_/])(map|plan|diagram|logo|coat[_ ]of[_ ]arms|flag|banner|seal|locator|screenshot|svg|road[_ ]?sign|distances?)(?:$|[\s_/.])|خريطة|شعار|علم|لافتة|مسافات/i;
const BLOCKED_CATEGORY = /road[_ ]?sign|distance[s]? marker/i;

const TOPIC_PROFILES: Array<{ match: RegExp; words: string[] }> = [
  {
    match: /مطعم|مأكولات|وجبات|بيتزا|مشاوي|مقهى|كافيه|قهوة|حلويات|مخبز|خباز|مثلجات|عصائر/,
    words: ['restaurant', 'cafe', 'café', 'coffee', 'pizza', 'grill', 'bakery', 'pastry', 'food', 'juice', 'ice cream'],
  },
  {
    match: /فندق|إيواء|نزل|بيت ضيافة|مخيم|منتجع/,
    words: ['hotel', 'hostel', 'guesthouse', 'guest house', 'resort', 'camping', 'auberge', 'lodge'],
  },
  {
    match: /مسجد|جامع|زاوية|مقام|ضريح/,
    words: ['mosque', 'masjid', 'zawiya', 'shrine', 'mausoleum', 'minaret'],
  },
  {
    match: /متحف|معلم|سياح|قلعة|قصر|أثر|تراث|سوق تقليدي|حديقة/,
    words: ['museum', 'fort', 'castle', 'palace', 'ruins', 'heritage', 'monument', 'ksar', 'kasbah', 'park', 'garden'],
  },
  {
    match: /صيدلية|صحة|مستشفى|عيادة|طبيب|مركز صحي/,
    words: ['pharmacy', 'hospital', 'clinic', 'medical', 'health'],
  },
  {
    match: /مدرسة|جامعة|معهد|مكتبة|تعليم|ثقافة/,
    words: ['school', 'university', 'institute', 'library', 'college'],
  },
  {
    match: /بنك|مصرف|تحويل|بريد/,
    words: ['bank', 'post office', 'atm'],
  },
  {
    match: /وقود|محطة|غاز/,
    words: ['fuel', 'petrol', 'gas station', 'service station'],
  },
  {
    match: /متجر|محل|سوق|مواد غذائية|بقالة|سوبرماركت|تسوق/,
    words: ['shop', 'store', 'market', 'supermarket', 'grocery', 'mall'],
  },
  {
    match: /ملابس|أزياء|نسيج|خياطة/,
    words: ['clothes', 'fashion', 'textile', 'tailor', 'dress'],
  },
  {
    match: /إلكترونيات|هاتف|حاسوب|كهرباء/,
    words: ['electronics', 'computer', 'phone', 'electric'],
  },
  {
    match: /سيارة|ميكانيك|قطع غيار|نقل|طاكسي|مركبات/,
    words: ['car', 'auto', 'garage', 'taxi', 'transport'],
  },
];

const ARABIC_STOPWORDS = new Set([
  'متجر', 'محل', 'مؤسسة', 'شركة', 'مركز', 'مكتب', 'وكالة', 'دار', 'بيت',
  'ال', 'و', 'في', 'من', 'على', 'إلى', 'عن', 'مع', 'الشعبية', 'الرئيسية',
]);

function argValue(name: string, fallback?: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

function argNumber(name: string, fallback: number): number {
  const value = Number(argValue(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function stripHtml(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function metaValue(
  meta: Record<string, { value?: unknown }> | undefined,
  key: string,
): string {
  return stripHtml(meta?.[key]?.value);
}

function parseCoordinate(value: string): number | null {
  if (value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function haversineMeters(
  latitude1: number,
  longitude1: number,
  latitude2: number,
  longitude2: number,
): number {
  const earthRadius = 6_371_000;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const deltaLatitude = toRadians(latitude2 - latitude1);
  const deltaLongitude = toRadians(longitude2 - longitude1);
  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(toRadians(latitude1)) *
      Math.cos(toRadians(latitude2)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return Math.round(2 * earthRadius * Math.asin(Math.sqrt(a)));
}

function filePageUrl(title: string): string {
  return `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

function candidateFromPage(
  page: CommonsPage,
  business: BusinessRow,
): CommonsCandidate | null {
  const info = page.imageinfo?.[0];
  if (!info) return null;

  const mime = info.mime ?? '';
  const width = Number(info.width ?? 0);
  const height = Number(info.height ?? 0);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null;
  if (width < 800 || height < 600) return null;
  const ratio = width / Math.max(height, 1);
  if (ratio < 0.42 || ratio > 2.8) return null;

  const title = page.title.replace(/^File:/, '').replace(/_/g, ' ');
  if (BLOCKED_TITLE.test(title)) return null;

  const meta = info.extmetadata;
  const categories = metaValue(meta, 'Categories');
  if (BLOCKED_CATEGORY.test(categories)) return null;
  const license = metaValue(meta, 'LicenseShortName');
  if (!ALLOWED_LICENSE.test(license)) return null;

  const url = info.thumburl || info.url;
  if (!url || !/^https:\/\//i.test(url)) return null;

  const metaLatitude = parseCoordinate(metaValue(meta, 'GPSLatitude'));
  const metaLongitude = parseCoordinate(metaValue(meta, 'GPSLongitude'));
  const hasCoordinates =
    metaLatitude !== null &&
    metaLongitude !== null &&
    Math.abs(metaLatitude) <= 90 &&
    Math.abs(metaLongitude) <= 180;
  const distanceMeters = hasCoordinates
    ? haversineMeters(business.latitude, business.longitude, metaLatitude!, metaLongitude!)
    : null;

  const artist =
    metaValue(meta, 'Artist') ||
    metaValue(meta, 'Credit') ||
    'مساهم في ويكيميديا كومنز';

  return {
    title,
    url,
    pageUrl: info.descriptionurl || filePageUrl(page.title),
    width,
    height,
    mime,
    license,
    artist,
    description: metaValue(meta, 'ImageDescription'),
    categories,
    latitude: hasCoordinates ? metaLatitude : null,
    longitude: hasCoordinates ? metaLongitude : null,
    distanceMeters,
  };
}

function searchableText(candidate: CommonsCandidate): string {
  return `${candidate.title} ${candidate.description} ${candidate.categories}`.toLowerCase();
}

/** Lowercase, strip accents/diacritics, and unify Arabic letter variants. */
function normalizeNameText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_NAME_WORDS = new Set([
  'hotel', 'restaurant', 'cafe', 'coffee', 'shop', 'store', 'market',
  'supermarket', 'pharmacy', 'hospital', 'clinic', 'school', 'bank',
  'station', 'center', 'centre', 'company', 'group', 'service', 'services',
  'resort', 'spa', 'hostel', 'lodge', 'camp', 'camping', 'guesthouse',
  'apartment', 'apartments', 'residence', 'suites', 'maison', 'museum',
  'مسجد', 'جامع', 'مطعم', 'فندق', 'مقهي', 'مقهى', 'كافيه', 'صيدليه', 'مستشفي',
  'عياده', 'مدرسه', 'بنك', 'محطه', 'سوق', 'شركه', 'مؤسسه', 'مركز', 'محل',
  'متحف', 'قصر', 'قلعه', 'زاويه', 'حديقه', 'مناره', 'نزل', 'مخيم', 'منتجع',
]);

/** City/region names collected from the catalog; these are not distinctive business names. */
const KNOWN_PLACES = new Set<string>();

/**
 * True only when the file title carries the business's distinctive name.
 * Description/category mentions are useful for ranking, but not proof that
 * the photo depicts this exact place.
 */
function exactNameMatch(businessName: string, candidateTitle: string): boolean {
  const name = normalizeNameText(businessName)
    .split(' ')
    .filter((token) => token.length >= 3 && !GENERIC_NAME_WORDS.has(token))
    .join(' ');
  if (name.replace(/\s/g, '').length < 4) return false;
  // A business named after its city/region ("تمنراست") would otherwise match
  // any photo of that place, including road signs and cityscapes.
  if (KNOWN_PLACES.has(name)) return false;
  return normalizeNameText(candidateTitle).includes(name);
}

function latinNameTokens(name: string): string[] {
  return (name.match(/[a-z][a-z0-9'&.-]{2,}/gi) ?? [])
    .map((token) => token.toLowerCase())
    .filter((token) => token.length >= 4 && !['shop', 'store', 'market', 'cafe'].includes(token));
}

function arabicNameTokens(name: string): string[] {
  return name
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .split(/[\s،,()\-/]+/)
    .filter((token) => token.length >= 3 && !ARABIC_STOPWORDS.has(token));
}

function scoreCandidate(
  business: BusinessRow,
  candidate: CommonsCandidate,
  usageCount: number,
): ScoredCandidate {
  const haystack = searchableText(candidate);
  const titleText = normalizeNameText(candidate.title);
  const exactName = exactNameMatch(business.name, candidate.title);
  let score = 0;
  let nameMatched = false;
  let topicMatched = false;

  for (const token of latinNameTokens(business.name)) {
    if (titleText.includes(normalizeNameText(token))) {
      score += 9;
      nameMatched = true;
    } else if (haystack.includes(token)) {
      score += 4;
    }
  }

  for (const token of arabicNameTokens(business.name)) {
    if (titleText.includes(normalizeNameText(token))) {
      score += 5;
      nameMatched = true;
    } else if (haystack.includes(token)) {
      score += 2;
    }
  }

  const profile = TOPIC_PROFILES.find(
    (entry) => entry.match.test(business.category) || entry.match.test(business.name),
  );
  if (profile) {
    let hits = 0;
    for (const word of profile.words) {
      if (haystack.includes(word)) {
        hits += 1;
        score += 3;
      }
    }
    topicMatched = hits > 0;
  }

  const distance = candidate.distanceMeters;
  if (distance !== null) {
    if (distance <= 150) score += 10;
    else if (distance <= 400) score += 8;
    else if (distance <= 1000) score += 5;
    else if (distance <= 2500) score += 3;
    else if (distance <= 6000) score += 1;
    else score -= 2;
  }

  // A distant, topically unrelated photo is noise; a close one is honest
  // neighbourhood context and is labelled as such in the UI.
  if (!topicMatched && !nameMatched && (distance === null || distance > 250)) {
    score -= 5;
  }
  if (candidate.width >= 1600 && candidate.height >= 1200) score += 1;
  if (candidate.width >= 2400) score += 1;
  score -= usageCount * 4;

  return { ...candidate, score, nameMatched, exactName, topicMatched };
}

let lastRequestAt = 0;

async function throttleRequests(): Promise<void> {
  const wait = 140 - (Date.now() - lastRequestAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
}

async function fetchJson(url: string, attempts = 4): Promise<CommonsResponse> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await throttleRequests();
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        continue;
      }
      if (!response.ok) {
        throw new Error(`Commons responded ${response.status}`);
      }
      return (await response.json()) as CommonsResponse;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Commons request failed');
}

function commonsUrl(params: Record<string, string>): string {
  return `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime|size',
    iiurlwidth: '1280',
    iiextmetadatafilter:
      'LicenseShortName|Artist|Credit|ImageDescription|Categories|GPSLatitude|GPSLongitude',
    ...params,
  }).toString()}`;
}

const geoCache = new Map<string, CommonsPage[]>();

async function geosearch(
  business: BusinessRow,
  radius: number,
): Promise<CommonsPage[]> {
  const key = `${business.latitude.toFixed(3)},${business.longitude.toFixed(3)},${radius}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  const payload = await fetchJson(
    commonsUrl({
      generator: 'geosearch',
      ggscoord: `${business.latitude}|${business.longitude}`,
      ggsradius: String(radius),
      ggslimit: '40',
      ggsnamespace: '6',
    }),
  );
  const pages = payload.query?.pages ?? [];
  geoCache.set(key, pages);
  return pages;
}

async function nameSearch(business: BusinessRow): Promise<CommonsPage[]> {
  const query = `${business.name} ${business.city ?? ''}`.trim();
  if (query.length < 4) return [];
  const payload = await fetchJson(
    commonsUrl({
      generator: 'search',
      gsrsearch: `${query} filetype:bitmap`,
      gsrnamespace: '6',
      gsrlimit: '20',
    }),
  );
  return payload.query?.pages ?? [];
}

async function pickImages(
  business: BusinessRow,
  options: { radius: number; maxPerBusiness: number; minScore: number; debug?: boolean },
  usage: Map<string, number>,
): Promise<ScoredCandidate[]> {
  const pages = await geosearch(business, options.radius);
  const candidates: ScoredCandidate[] = [];

  for (const page of pages) {
    const candidate = candidateFromPage(page, business);
    if (!candidate) continue;
    candidates.push(scoreCandidate(business, candidate, usage.get(candidate.url) ?? 0));
  }

  // GeoSearch only returns files indexed with a location template. Many
  // Commons photos carry EXIF coordinates (or none at all) and are only
  // reachable through text search, so always merge both result sets.
  const searched = await nameSearch(business);
  for (const page of searched) {
    const candidate = candidateFromPage(page, business);
    if (!candidate) continue;
    // A global title search can surface the same name hundreds of kilometres
    // away (routes, other cities). Keep only local or uncatalogued photos
    // whose title actually names the business.
    if (
      candidate.distanceMeters !== null &&
      candidate.distanceMeters > options.radius
    ) {
      continue;
    }
    const scored = scoreCandidate(business, candidate, usage.get(candidate.url) ?? 0);
    if (scored.distanceMeters === null && !scored.nameMatched) continue;
    candidates.push(scored);
  }

  if (options.debug) {
    console.log(
      `    debug: geo=${pages.length}, search=${searched.length}, usable=${candidates.length}`,
    );
    for (const candidate of [...candidates].sort((a, b) => b.score - a.score).slice(0, 5)) {
      console.log(
        `    debug: score=${candidate.score} dist=${candidate.distanceMeters ?? '-'} ` +
          `exact=${candidate.exactName} name=${candidate.nameMatched} topic=${candidate.topicMatched} ` +
          `| ${candidate.title}`,
      );
    }
  }

  const existingSlots = Math.max(0, options.maxPerBusiness - business.image_count);
  const seen = new Set<string>();
  return candidates
    .filter((candidate) => candidate.score >= options.minScore)
    // The catalog already has illustrative/category images. This script now
    // adds only photos we can tie to the place itself (exact or nearby).
    .filter((candidate) => matchTypeFor(candidate) !== 'category')
    // Do not reuse the same Commons photo across businesses in one run.
    .filter((candidate) => !usage.has(candidate.url))
    .sort((a, b) => b.score - a.score)
    .filter((candidate) => {
      if (seen.has(candidate.url)) return false;
      seen.add(candidate.url);
      return true;
    })
    .slice(0, existingSlots);
}

function matchTypeFor(candidate: ScoredCandidate): 'exact' | 'nearby' | 'category' {
  const closeEnoughForExact =
    candidate.distanceMeters === null || candidate.distanceMeters <= 2500;
  if (candidate.exactName && closeEnoughForExact) return 'exact';
  if (candidate.distanceMeters !== null && candidate.distanceMeters <= 2500) return 'nearby';
  return 'category';
}

function captionFor(business: BusinessRow, candidate: ScoredCandidate): string {
  const matchType = matchTypeFor(candidate);
  if (matchType === 'exact') return `${business.name} — صورة من ويكيميديا كومنز`;
  if (matchType === 'nearby') return `صورة من محيط ${business.name}`;
  return `صورة توضيحية — ${business.category}`;
}

function attributionFor(candidate: ScoredCandidate): string {
  const author = candidate.artist.replace(/\s+/g, ' ').slice(0, 180);
  return `${author} — ويكيميديا كومنز (${candidate.license})`;
}

async function loadBusinesses(
  pool: pg.Pool,
  options: {
    limit: number;
    city: string | null;
    name: string | null;
    all: boolean;
    maxPerBusiness: number;
  },
): Promise<BusinessRow[]> {
  const result = await pool.query(
    `select b.id, b.name, b.kind, b.category, b.city, b.latitude::float8, b.longitude::float8,
            (select count(*)::int from business_images bi where bi.business_id = b.id) as image_count,
            (select coalesce(max(sort_order), -1)::int from business_images bi where bi.business_id = b.id) as max_sort,
            (select coalesce(bool_or(is_cover), false) from business_images bi where bi.business_id = b.id) as has_cover
     from businesses b
     where b.status = 'published'
       and b.latitude is not null
       and b.longitude is not null
       and ($1::text is null or b.city = $1)
       and ($5::text is null or b.name ilike '%' || $5 || '%')
       and ($2::boolean or not exists (
         select 1 from business_images bi where bi.business_id = b.id
       ))
       and (select count(*) from business_images bi where bi.business_id = b.id) < $3
     order by image_count asc, b.created_at desc
     limit $4`,
    [options.city, options.all, options.maxPerBusiness, options.limit, options.name],
  );
  return result.rows as BusinessRow[];
}

async function insertImage(
  pool: pg.Pool,
  business: BusinessRow,
  candidate: ScoredCandidate,
  cover: boolean,
  sortOrder: number,
): Promise<boolean> {
  const result = await pool.query(
    `insert into business_images (
       business_id, url, source, license, attribution, caption, is_cover,
       sort_order, match_type, width, height, source_url
     ) values ($1, $2, 'wikimedia', $3, $4, $5, $6, $7, $8, $9, $10, $11)
     on conflict (business_id, url) do nothing
     returning id`,
    [
      business.id,
      candidate.url,
      candidate.license,
      attributionFor(candidate),
      captionFor(business, candidate),
      cover,
      sortOrder,
      matchTypeFor(candidate),
      candidate.width,
      candidate.height,
      candidate.pageUrl,
    ],
  );
  return (result.rowCount ?? 0) > 0;
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

  const dryRun = hasFlag('dry-run');
  const all = hasFlag('all');
  const debug = hasFlag('debug');
  const limit = argNumber('limit', 100);
  const radius = argNumber('radius', 12_000);
  const maxPerBusiness = argNumber('max-per-business', 3);
  const minScore = argNumber('min-score', 6);
  const city = argValue('city') ?? null;
  const name = argValue('name') ?? null;

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  const businesses = await loadBusinesses(pool, { limit, city, name, all, maxPerBusiness });
  const placeRows = await pool.query<{ city: string }>(
    `select distinct city from businesses
     where status = 'published' and city is not null and city <> ''`,
  );
  for (const row of placeRows.rows) {
    const place = normalizeNameText(row.city);
    if (place.length >= 3) KNOWN_PLACES.add(place);
  }

  console.log('Wikimedia Commons enrichment');
  console.log(`  mode: ${dryRun ? 'dry-run' : 'write'}`);
  console.log(`  businesses: ${businesses.length}`);
  if (city) console.log(`  city filter: ${city}`);
  if (name) console.log(`  name filter: ${name}`);
  console.log(`  radius: ${radius}m, max/business: ${maxPerBusiness}, min score: ${minScore}`);

  const usage = new Map<string, number>();
  let inserted = 0;
  let covers = 0;
  let assigned = 0;

  try {
    for (const [index, business] of businesses.entries()) {
      let picks: ScoredCandidate[] = [];
      try {
        picks = await pickImages(
          business,
          { radius, maxPerBusiness, minScore, debug },
          usage,
        );
      } catch (error) {
        console.warn(
          `  ! ${business.name}: ${error instanceof Error ? error.message : 'query failed'}`,
        );
        continue;
      }

      if (picks.length === 0) {
        console.log(`  · ${index + 1}/${businesses.length} ${business.name}: no photo`);
        continue;
      }

      let needsCover = !business.has_cover && business.image_count === 0;
      let nextSort = business.max_sort + 1;
      for (const candidate of picks) {
        assigned += 1;
        const cover = needsCover;
        const type = matchTypeFor(candidate);
        console.log(
          `  + ${business.name} [${type}, ${candidate.score}] ${candidate.title.slice(0, 62)}`,
        );
        if (dryRun) {
          if (cover) covers += 1;
          needsCover = false;
          nextSort += 1;
          continue;
        }
        const ok = await insertImage(pool, business, candidate, cover, nextSort);
        if (ok) {
          inserted += 1;
          if (cover) covers += 1;
          needsCover = false;
          nextSort += 1;
        }
      }

      for (const candidate of picks) {
        usage.set(candidate.url, (usage.get(candidate.url) ?? 0) + 1);
      }

      await new Promise((resolve) => setTimeout(resolve, 160));
    }
  } finally {
    await pool.end();
  }

  console.log(
    `Done: ${assigned} assignments, ${dryRun ? 'would insert' : 'inserted'} ${inserted} photos, ${covers} covers.`,
  );
}

await main();
