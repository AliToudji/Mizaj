import type { Database } from '../db.js';
import type { BusinessKind } from './businesses.js';

const EARTH_RADIUS_METERS = 6_371_008.8;

// Grid clustering bounds. 180 / 2**zoom is clamped so that very low zoom
// levels do not collapse the whole province into one cell and very high zoom
// levels stay cheap (and numerically sane) on plain double precision maths.
const MIN_CELL_DEGREES = 0.0005;
const MAX_CELL_DEGREES = 5;
const MAX_CLUSTER_CELLS = 400;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in metres (haversine, mean Earth radius). */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * SQL twin of {@link haversineMeters}. Only ever receives placeholder names
 * built by the query builders below, never raw user input.
 */
export function distanceMetersSql(
  latParam: string,
  lngParam: string,
  latColumn = 'b.latitude',
  lngColumn = 'b.longitude',
): string {
  return `(${EARTH_RADIUS_METERS} * 2 * asin(least(1::float8, sqrt(
    power(sin(radians(${latColumn} - ${latParam}) / 2), 2) +
    cos(radians(${latParam})) * cos(radians(${latColumn})) *
    power(sin(radians(${lngColumn} - ${lngParam}) / 2), 2)
  ))))`;
}

export interface GeoBbox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

interface GeoFilterInput {
  bbox?: GeoBbox | null;
  kind?: BusinessKind | null;
  category?: string | null;
  q?: string | null;
}

export interface GeoPointOptions extends GeoFilterInput {
  lat?: number | null;
  lng?: number | null;
  limit: number;
}

export interface GeoClusterOptions extends GeoFilterInput {
  bbox: GeoBbox;
  zoom: number;
}

export interface GeoPoint {
  id: string;
  name: string;
  slug: string;
  kind: string;
  category: string;
  city: string | null;
  latitude: number;
  longitude: number;
  rating: number;
  reviewCount: number;
  coverImageUrl: string | null;
  distanceMeters: number | null;
}

export interface GeoCluster {
  latitude: number;
  longitude: number;
  count: number;
  id?: string;
  name?: string;
  slug?: string;
  kind?: string;
  rating?: number;
  reviewCount?: number;
  coverImageUrl?: string | null;
}

interface FilterParts {
  clauses: string[];
  values: unknown[];
}

/** Builds the shared WHERE fragments, numbering placeholders from `start`. */
function geoFilters(options: GeoFilterInput, start: number): FilterParts {
  const clauses = [
    `b.status = 'published'`,
    'b.latitude is not null',
    'b.longitude is not null',
  ];
  const values: unknown[] = [];
  const param = (value: unknown): string => {
    values.push(value);
    return `$${start + values.length - 1}`;
  };

  if (options.bbox) {
    const minLng = param(options.bbox.minLng);
    const maxLng = param(options.bbox.maxLng);
    const minLat = param(options.bbox.minLat);
    const maxLat = param(options.bbox.maxLat);
    clauses.push(
      `b.longitude between ${minLng} and ${maxLng}`,
      `b.latitude between ${minLat} and ${maxLat}`,
    );
  }

  if (options.kind) {
    clauses.push(`b.kind = ${param(options.kind)}`);
  }

  const category = options.category?.trim() ?? '';
  if (category) {
    clauses.push(`b.category = ${param(category)}`);
  }

  const term = options.q?.trim() ?? '';
  if (term) {
    const q = param(term);
    clauses.push(
      `(b.name ilike '%' || ${q} || '%' or b.category ilike '%' || ${q} || '%' or coalesce(b.city, '') ilike '%' || ${q} || '%')`,
    );
  }

  return { clauses, values };
}

const GEO_COVER_IMAGE_JOIN = `
  left join lateral (
    select bi.url
    from business_images bi
    where bi.business_id = b.id and bi.is_cover = true
    order by bi.sort_order asc, bi.created_at asc
    limit 1
  ) ci on true
`;

function roundMeters(value: number): number {
  return Math.round(value);
}

function roundCoordinate(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function mapGeoPoint(row: Record<string, unknown>): GeoPoint {
  const distance = row.distance_meters;
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    kind: String(row.kind),
    category: String(row.category),
    city: (row.city as string | null) ?? null,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    rating: Number(row.rating ?? 0),
    reviewCount: Number(row.review_count ?? 0),
    coverImageUrl: (row.cover_image_url as string | null) ?? null,
    distanceMeters:
      distance === null || distance === undefined ? null : roundMeters(Number(distance)),
  };
}

export async function listGeoPoints(
  db: Database,
  options: GeoPointOptions,
  // Reserved for per-user annotations. The geo payload is public on purpose,
  // so nothing user specific is projected here.
  _userId?: string | null,
): Promise<{ items: GeoPoint[]; total: number; truncated: boolean }> {
  const limit = Math.min(Math.max(Math.trunc(options.limit) || 1, 1), 500);
  const hasCenter =
    options.lat !== null &&
    options.lat !== undefined &&
    options.lng !== null &&
    options.lng !== undefined &&
    Number.isFinite(options.lat) &&
    Number.isFinite(options.lng);

  const values: unknown[] = [];
  let distanceExpr = 'null::float8';
  let orderBy =
    'coalesce(s.rating, 0) desc, coalesce(s.review_count, 0) desc, b.name asc';
  if (hasCenter) {
    values.push(options.lat, options.lng);
    distanceExpr = distanceMetersSql('$1', '$2');
    orderBy = 'distance_meters asc, coalesce(s.rating, 0) desc, b.name asc';
  }

  const filters = geoFilters(options, values.length + 1);
  const params = [...values, ...filters.values];

  const itemsResult = await db.query(
    `select b.id, b.name, b.slug, b.kind, b.category, b.city, b.latitude, b.longitude,
            coalesce(s.rating, 0)::float8 as rating,
            coalesce(s.review_count, 0)::int as review_count,
            ci.url as cover_image_url,
            ${distanceExpr} as distance_meters
     from businesses b
     left join business_stats s on s.id = b.id
     ${GEO_COVER_IMAGE_JOIN}
     where ${filters.clauses.join('\n       and ')}
     order by ${orderBy}
     limit $${params.length + 1}`,
    [...params, limit],
  );

  const countFilters = geoFilters(options, 1);
  const countResult = await db.query(
    `select count(*)::int as total
     from businesses b
     where ${countFilters.clauses.join('\n       and ')}`,
    countFilters.values,
  );

  const items = itemsResult.rows.map(mapGeoPoint);
  const total = Number(countResult.rows[0]?.total ?? 0);

  return { items, total, truncated: total > items.length };
}

/** Grid cell size in degrees for a slippy-map zoom level. */
export function clusterCellDegrees(zoom: number): number {
  const safeZoom = Math.min(Math.max(Math.round(zoom) || 0, 3), 20);
  const raw = 180 / 2 ** safeZoom;
  return Math.min(Math.max(raw, MIN_CELL_DEGREES), MAX_CELL_DEGREES);
}

export async function clusterGeoPoints(
  db: Database,
  options: GeoClusterOptions,
): Promise<{ items: GeoCluster[]; total: number }> {
  const cell = clusterCellDegrees(options.zoom);
  // $1 is the cell size, filters start at $2.
  const filters = geoFilters(options, 2);
  const values: unknown[] = [cell, ...filters.values];

  const source = `
    with pts as (
      select b.id, b.name, b.slug, b.kind, b.latitude, b.longitude,
             coalesce(s.rating, 0)::float8 as rating,
             coalesce(s.review_count, 0)::int as review_count,
             ci.url as cover_image_url,
             floor(b.latitude / $1)::bigint as cell_lat,
             floor(b.longitude / $1)::bigint as cell_lng
      from businesses b
      left join business_stats s on s.id = b.id
      ${GEO_COVER_IMAGE_JOIN}
      where ${filters.clauses.join('\n        and ')}
    )
  `;

  const [itemsResult, totalResult] = await Promise.all([
    db.query(
      `${source}
       select count(*)::int as count,
              avg(latitude)::float8 as latitude,
              avg(longitude)::float8 as longitude,
              (array_agg(id order by review_count desc, rating desc, name asc, id))[1] as id,
              (array_agg(name order by review_count desc, rating desc, name asc, id))[1] as name,
              (array_agg(slug order by review_count desc, rating desc, name asc, id))[1] as slug,
              (array_agg(kind order by review_count desc, rating desc, name asc, id))[1] as kind,
              (array_agg(rating order by review_count desc, rating desc, name asc, id))[1] as rating,
              (array_agg(review_count order by review_count desc, rating desc, name asc, id))[1] as review_count,
              (array_agg(cover_image_url order by review_count desc, rating desc, name asc, id))[1] as cover_image_url
       from pts
       group by cell_lat, cell_lng
       order by count(*) desc, avg(latitude) asc, avg(longitude) asc
       limit ${MAX_CLUSTER_CELLS}`,
      values,
    ),
    db.query(
      `${source}
       select count(*)::int as total
       from (select 1 from pts group by cell_lat, cell_lng) cells`,
      values,
    ),
  ]);

  const items: GeoCluster[] = itemsResult.rows.map((row) => {
    const count = Number(row.count ?? 0);
    const base: GeoCluster = {
      latitude: roundCoordinate(Number(row.latitude)),
      longitude: roundCoordinate(Number(row.longitude)),
      count,
    };
    if (count !== 1) return base;
    return {
      ...base,
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
      kind: String(row.kind),
      rating: Number(row.rating ?? 0),
      reviewCount: Number(row.review_count ?? 0),
      coverImageUrl: (row.cover_image_url as string | null) ?? null,
    };
  });

  return { items, total: Number(totalResult.rows[0]?.total ?? 0) };
}
