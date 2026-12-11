import { randomBytes } from 'node:crypto';
import type { Database } from '../db.js';
import { withTransaction } from '../db.js';
import { ApiError } from '../errors.js';
import { mapBusiness, mapImage, mapPublicUser, mapReview } from '../mappers.js';
import { distanceMetersSql } from './geo.js';
import {
  getBusinessFollowedActivity,
  getFollowingFeed,
  recordBusinessCreatedActivity,
  recordFavoriteActivity,
  recordReviewActivity,
  removeFavoriteActivity,
  removeReviewActivity,
} from './social.js';

export type BusinessKind = 'store' | 'place' | 'service';
export type BusinessSort = 'newest' | 'rating' | 'reviews' | 'name';

export interface BusinessListOptions {
  kind?: BusinessKind;
  q?: string;
  category?: string;
  city?: string;
  sort?: BusinessSort;
  limit: number;
  offset: number;
}

export interface BusinessInput {
  kind: BusinessKind;
  name: string;
  category: string;
  description?: string | null;
  city: string;
  address?: string | null;
  contacts: Record<string, string>;
  openingHours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface NearbyOptions {
  lat: number;
  lng: number;
  radiusMeters: number;
  limit: number;
  kind?: BusinessKind | null;
  category?: string | null;
}

const BUSINESS_SELECT = businessSelect();

/**
 * `BUSINESS_SELECT` plus extra projection columns. Always projects `b.*`
 * fields through `mapBusiness`; `extraColumns` is appended to the select list
 * (it must start with a comma).
 */
function businessSelect(extraColumns = ''): string {
  return `
  select b.id, b.owner_id, b.kind, b.name, b.slug, b.category, b.description,
         b.city, b.address, b.contacts, b.opening_hours, b.verified_at,
         b.views_count, b.created_at, b.updated_at, b.status,
         b.source, b.source_id, b.source_url, b.latitude, b.longitude, b.attribution,
         coalesce(s.rating, 0)::float8 as rating,
         coalesce(s.review_count, 0)::int as review_count,
         (f.user_id is not null) as is_favorite,
         ci.url as cover_image_url,
         ci.caption as cover_image_caption,
         ci.attribution as cover_image_attribution,
         ou.first_name as owner_first_name, ou.last_name as owner_last_name,
         ou.username as owner_username, ou.photo_url as owner_photo_url${extraColumns}
  from businesses b
  left join business_stats s on s.id = b.id
  left join favorites f on f.business_id = b.id and f.user_id = $1::uuid
  left join lateral (
    select bi.url, bi.caption, bi.attribution
    from business_images bi
    where bi.business_id = b.id and bi.is_cover = true
    order by bi.sort_order asc, bi.created_at asc
    limit 1
  ) ci on true
  left join users ou on ou.id = b.owner_id
`;
}

const REVIEW_SELECT = `
  select r.id, r.rating, r.body, r.created_at, r.updated_at,
         u.id as user_id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium
  from reviews r
  join users u on u.id = r.user_id
`;

const ORDER_BY: Record<BusinessSort, string> = {
  newest: 'b.created_at desc',
  rating: 'coalesce(s.rating, 0) desc, coalesce(s.review_count, 0) desc, b.created_at desc',
  reviews: 'coalesce(s.review_count, 0) desc, coalesce(s.rating, 0) desc, b.created_at desc',
  name: 'b.name asc',
};

function filters(start = 2) {
  const kindParam = start;
  const qParam = start + 1;
  const categoryParam = start + 2;
  const cityParam = start + 3;
  return `
    b.status = 'published'
    and ($${kindParam}::text is null or b.kind = $${kindParam})
    and (
      $${qParam}::text = '' or
      b.name ilike '%' || $${qParam} || '%' or
      coalesce(b.description, '') ilike '%' || $${qParam} || '%' or
      b.category ilike '%' || $${qParam} || '%' or
      coalesce(b.city, '') ilike '%' || $${qParam} || '%'
    )
    and ($${categoryParam}::text = '' or b.category = $${categoryParam})
    and ($${cityParam}::text = '' or b.city = $${cityParam})
  `;
}

export async function listBusinesses(
  db: Database,
  options: BusinessListOptions,
  userId?: string | null,
) {
  const q = options.q?.trim() ?? '';
  const category = options.category?.trim() ?? '';
  const city = options.city?.trim() ?? '';
  const sort = options.sort ?? 'newest';
  const orderBy = ORDER_BY[sort] ?? ORDER_BY.newest;

  const result = await db.query(
    `${BUSINESS_SELECT}
     where ${filters()}
     order by ${orderBy}
     limit $6 offset $7`,
    [
      userId ?? null,
      options.kind ?? null,
      q,
      category,
      city,
      options.limit,
      options.offset,
    ],
  );

  const countResult = await db.query(
    `select count(*)::int as total
     from businesses b
     where ${filters(1)}`,
    [options.kind ?? null, q, category, city],
  );

  return {
    items: result.rows.map(mapBusiness),
    total: Number(countResult.rows[0]?.total ?? 0),
  };
}

async function getBusinessRow(
  db: Database,
  idOrSlug: string,
  userId?: string | null,
  includeUnpublished = false,
) {
  const result = await db.query(
    `${BUSINESS_SELECT}
     where (b.id::text = $2 or b.slug = $2)
       and ($3::boolean or b.status = 'published')
     limit 1`,
    [userId ?? null, idOrSlug, includeUnpublished],
  );
  return result.rows[0] ?? null;
}

/**
 * Records a view once per viewer per day. Returns true only when the row was
 * actually inserted, so `businesses.views_count` never double counts.
 */
async function registerBusinessView(
  db: Database,
  businessId: string,
  viewerKey: string | null,
): Promise<boolean> {
  if (!viewerKey) return false;
  const result = await db.query(
    `insert into business_views (business_id, viewer_key)
     values ($1, $2)
     on conflict (business_id, viewer_key, viewed_on) do nothing
     returning business_id`,
    [businessId, viewerKey],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function getBusiness(
  db: Database,
  idOrSlug: string,
  userId?: string | null,
  viewerKey?: string | null,
) {
  const row = await getBusinessRow(db, idOrSlug, userId);
  if (!row) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود أو لم يعد منشورًا.');
  }

  const counted = await registerBusinessView(db, row.id, viewerKey ?? null);
  if (counted) {
    await db.query('update businesses set views_count = views_count + 1 where id = $1', [row.id]);
  }

  const reviewsResult = await db.query(
    `${REVIEW_SELECT}
     where r.business_id = $1 and r.status = 'published'
     order by r.created_at desc, r.id desc
     limit 50`,
    [row.id],
  );

  const distributionResult = await db.query(
    `select rating, count(*)::int as count
     from reviews
     where business_id = $1 and status = 'published'
     group by rating
     order by rating desc`,
    [row.id],
  );

  const imagesResult = await db.query(
    `select id, url, source, license, attribution, caption, match_type,
            source_url, uploaded_by, width, height, is_cover, sort_order
     from business_images
     where business_id = $1
     order by is_cover desc, sort_order asc, created_at asc`,
    [row.id],
  );

  let myReview = null;
  if (userId) {
    const myReviewResult = await db.query(
      `${REVIEW_SELECT}
       where r.business_id = $1 and r.user_id = $2 and r.status = 'published'
       limit 1`,
      [row.id, userId],
    );
    myReview = myReviewResult.rows[0] ? mapReview(myReviewResult.rows[0]) : null;
  }

  const followedActivity = userId
    ? await getBusinessFollowedActivity(db, row.id, userId, 5)
    : [];

  return {
    business: mapBusiness(row),
    reviews: reviewsResult.rows.map(mapReview),
    distribution: distributionResult.rows.map((item) => ({
      rating: Number(item.rating),
      count: Number(item.count),
    })),
    images: imagesResult.rows.map(mapImage),
    myReview,
    followedActivity,
  };
}

export async function getHome(db: Database, userId?: string | null) {
  const [latest, topRated, places, categories, stats, people, suggested] = await Promise.all([
    listBusinesses(db, { sort: 'newest', limit: 6, offset: 0 }, userId),
    listBusinesses(db, { sort: 'rating', limit: 6, offset: 0 }, userId),
    listBusinesses(db, { kind: 'place', sort: 'newest', limit: 4, offset: 0 }, userId),
    db.query(
      `select category, count(*)::int as count
       from businesses
       where status = 'published'
       group by category
       order by count desc, category asc
       limit 12`,
    ),
    db.query(
      `select
         (select count(*)::int from businesses where status = 'published') as businesses,
         (select count(*)::int from reviews where status = 'published') as reviews,
         (select count(*)::int from users) as people`,
    ),
    db.query(
      `select u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
              u.role, u.created_at,
              count(r.id)::int as reviews_count,
              (select count(*)::int from follows f where f.following_id = u.id) as followers_count,
              (select count(*)::int from follows f where f.follower_id = u.id) as following_count,
              exists(
                select 1 from follows f
                where f.follower_id = $1::uuid and f.following_id = u.id
              ) as is_following
       from users u
       left join reviews r on r.user_id = u.id and r.status = 'published'
       group by u.id
       order by u.created_at desc
       limit 6`,
      [userId ?? null],
    ),
    db.query(
      `select u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
              u.role, u.created_at,
              (select count(*)::int from reviews r
               where r.user_id = u.id and r.status = 'published') as reviews_count,
              (select count(*)::int from follows f
               where f.following_id = u.id) as followers_count,
              (select count(*)::int from follows f
               where f.follower_id = u.id) as following_count,
              exists(
                select 1 from follows f
                where f.follower_id = $1::uuid and f.following_id = u.id
              ) as is_following
       from users u
       where ($1::uuid is null or u.id <> $1::uuid)
         and ($1::uuid is null or not exists (
           select 1 from follows f
           where f.follower_id = $1::uuid and f.following_id = u.id
         ))
       order by followers_count desc, reviews_count desc, u.created_at desc
       limit 6`,
      [userId ?? null],
    ),
  ]);

  const followingFeed = userId
    ? (await getFollowingFeed(db, userId, 6, 0)).items
    : [];

  return {
    latest: latest.items,
    topRated: topRated.items.filter((item) => item.reviewCount > 0),
    places: places.items,
    categories: categories.rows.map((row) => ({
      category: row.category,
      count: Number(row.count),
    })),
    stats: {
      businesses: Number(stats.rows[0]?.businesses ?? 0),
      reviews: Number(stats.rows[0]?.reviews ?? 0),
      people: Number(stats.rows[0]?.people ?? 0),
    },
    people: people.rows.map(mapPublicUser),
    suggestedPeople: suggested.rows.map(mapPublicUser),
    followingFeed,
  };
}

export async function searchAll(db: Database, q: string, userId?: string | null) {
  const term = q.trim();
  if (term.length < 2) {
    return { businesses: [], people: [] };
  }

  const [businesses, people] = await Promise.all([
    listBusinesses(db, { q: term, sort: 'rating', limit: 8, offset: 0 }, userId),
    db.query(
      `select u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
              u.role, u.created_at, count(r.id)::int as reviews_count
       from users u
       left join reviews r on r.user_id = u.id and r.status = 'published'
       where (
         u.first_name ilike '%' || $1 || '%' or
         coalesce(u.last_name, '') ilike '%' || $1 || '%' or
         coalesce(u.username, '') ilike '%' || $1 || '%'
       )
       group by u.id
       order by u.created_at desc
       limit 8`,
      [term],
    ),
  ]);

  return {
    businesses: businesses.items,
    people: people.rows.map(mapPublicUser),
  };
}

export async function searchSuggestions(db: Database, q: string) {
  const term = q.trim();
  if (term.length < 2) {
    return { businesses: [], categories: [], cities: [] };
  }

  const [businesses, categories, cities] = await Promise.all([
    db.query(
      `select b.id, b.name, b.slug, b.city, b.category, b.kind,
              coalesce(s.rating, 0)::float8 as rating,
              coalesce(s.review_count, 0)::int as review_count
       from businesses b
       left join business_stats s on s.id = b.id
       where b.status = 'published' and (
         b.name ilike '%' || $1 || '%' or
         b.category ilike '%' || $1 || '%' or
         coalesce(b.city, '') ilike '%' || $1 || '%'
       )
       order by coalesce(s.rating, 0) desc, coalesce(s.review_count, 0) desc, b.name asc
       limit 6`,
      [term],
    ),
    db.query(
      `select category as value, count(*)::int as count
       from businesses
       where status = 'published' and category ilike '%' || $1 || '%'
       group by category
       order by count desc, category asc
       limit 5`,
      [term],
    ),
    db.query(
      `select city as value, count(*)::int as count
       from businesses
       where status = 'published' and city is not null and city ilike '%' || $1 || '%'
       group by city
       order by count desc, city asc
       limit 5`,
      [term],
    ),
  ]);

  return {
    businesses: businesses.rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      city: row.city ?? null,
      category: row.category,
      kind: row.kind,
      rating: Number(row.rating ?? 0),
      reviewCount: Number(row.review_count ?? 0),
    })),
    categories: categories.rows.map((row) => ({
      value: row.value,
      count: Number(row.count),
    })),
    cities: cities.rows.map((row) => ({
      value: row.value,
      count: Number(row.count),
    })),
  };
}

export async function listNearbyBusinesses(
  db: Database,
  options: NearbyOptions,
  userId?: string | null,
) {
  const values: unknown[] = [userId ?? null];
  const param = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };

  const distance = distanceMetersSql(param(options.lat), param(options.lng));
  const clauses = [
    `b.status = 'published'`,
    'b.latitude is not null',
    'b.longitude is not null',
    `${distance} <= ${param(options.radiusMeters)}`,
  ];
  if (options.kind) clauses.push(`b.kind = ${param(options.kind)}`);
  const category = options.category?.trim() ?? '';
  if (category) clauses.push(`b.category = ${param(category)}`);
  const limit = param(Math.min(Math.max(Math.trunc(options.limit) || 1, 1), 50));

  const result = await db.query(
    `${businessSelect(`,\n         ${distance} as distance_meters`)}
     where ${clauses.join('\n       and ')}
     order by distance_meters asc, coalesce(s.rating, 0) desc, b.name asc
     limit ${limit}`,
    values,
  );

  return result.rows.map((row) => ({
    ...mapBusiness(row),
    distanceMeters: Math.round(Number(row.distance_meters ?? 0)),
  }));
}

export async function listBusinessReviews(
  db: Database,
  idOrSlug: string,
  page: number,
  limit: number,
) {
  const business = await db.query(
    `select id from businesses where (id::text = $1 or slug = $1) and status = 'published'`,
    [idOrSlug],
  );
  const businessId: string | undefined = business.rows[0]?.id;
  if (!businessId) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود أو لم يعد منشورًا.');
  }

  const safeLimit = Math.min(Math.max(Math.trunc(limit) || 1, 1), 50);
  const safePage = Math.min(Math.max(Math.trunc(page) || 1, 1), 100);

  const [reviewsResult, countResult] = await Promise.all([
    db.query(
      `${REVIEW_SELECT}
       where r.business_id = $1 and r.status = 'published'
       order by r.created_at desc, r.id desc
       limit $2 offset $3`,
      [businessId, safeLimit, (safePage - 1) * safeLimit],
    ),
    db.query(
      `select count(*)::int as total
       from reviews
       where business_id = $1 and status = 'published'`,
      [businessId],
    ),
  ]);

  return {
    items: reviewsResult.rows.map(mapReview),
    total: Number(countResult.rows[0]?.total ?? 0),
    page: safePage,
    limit: safeLimit,
  };
}

export async function getFavorites(db: Database, userId: string) {
  const result = await db.query(
    `${BUSINESS_SELECT}
     where b.status = 'published' and f.user_id is not null
     order by f.created_at desc
     limit $2`,
    [userId, 50],
  );
  return result.rows.map(mapBusiness);
}

export async function getMyBusinesses(db: Database, userId: string) {
  const result = await db.query(
    `${BUSINESS_SELECT}
     where b.owner_id = $2::uuid and b.status <> 'deleted'
     order by b.created_at desc`,
    [userId, userId],
  );
  return result.rows.map(mapBusiness);
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'business'}-${randomBytes(3).toString('hex')}`;
}

export async function createBusiness(
  db: Database,
  userId: string,
  input: BusinessInput,
  status: 'published' | 'pending' = 'published',
) {
  const result = await db.query(
    `insert into businesses (
       owner_id, kind, name, slug, category, description, city, address, contacts,
       opening_hours, latitude, longitude, status
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
     returning id`,
    [
      userId,
      input.kind,
      input.name,
      slugify(input.name),
      input.category,
      input.description ?? null,
      input.city,
      input.address ?? null,
      JSON.stringify(input.contacts ?? {}),
      input.openingHours ?? null,
      input.latitude ?? null,
      input.longitude ?? null,
      status,
    ],
  );

  const row = await getBusinessRow(db, result.rows[0].id, userId, true);
  if (!row) {
    throw new ApiError(500, 'business_create_failed', 'تعذّر إنشاء النشاط.');
  }
  await recordBusinessCreatedActivity(
    db,
    userId,
    row.id,
    input.description?.slice(0, 280) ?? null,
  );
  return mapBusiness(row);
}

export async function updateBusiness(
  db: Database,
  userId: string,
  id: string,
  input: Partial<BusinessInput>,
) {
  const fields: string[] = [];
  const values: unknown[] = [];

  const push = (column: string, value: unknown) => {
    values.push(value);
    fields.push(`${column} = $${values.length}`);
  };

  if (input.kind !== undefined) push('kind', input.kind);
  if (input.name !== undefined) push('name', input.name);
  if (input.category !== undefined) push('category', input.category);
  if (input.description !== undefined) push('description', input.description);
  if (input.city !== undefined) push('city', input.city);
  if (input.address !== undefined) push('address', input.address);
  if (input.contacts !== undefined) push('contacts', JSON.stringify(input.contacts));
  if (input.openingHours !== undefined) push('opening_hours', input.openingHours);
  if (input.latitude !== undefined) push('latitude', input.latitude);
  if (input.longitude !== undefined) push('longitude', input.longitude);

  if (fields.length === 0) {
    throw new ApiError(400, 'empty_update', 'لا توجد بيانات للتحديث.');
  }

  values.push(id, userId);
  const idIndex = values.length - 1;
  const ownerIndex = values.length;

  const result = await db.query(
    `update businesses
     set ${fields.join(', ')}, updated_at = now()
     where id = $${idIndex} and owner_id = $${ownerIndex}
       and status = 'published'
     returning id`,
    values,
  );

  if (!result.rows[0]) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود أو لا تملكه.');
  }

  const row = await getBusinessRow(db, id, userId);
  if (!row) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود.');
  }
  return mapBusiness(row);
}

export async function hideBusiness(db: Database, userId: string, id: string) {
  const result = await db.query(
    `update businesses
     set status = 'hidden', updated_at = now()
     where id = $1 and owner_id = $2
     returning id`,
    [id, userId],
  );
  if (!result.rows[0]) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود أو لا تملكه.');
  }
  return { hidden: true };
}

export async function upsertReview(
  db: Database,
  userId: string,
  businessId: string,
  rating: number,
  body: string | null,
) {
  const business = await db.query(
    `select id from businesses where id = $1 and status = 'published'`,
    [businessId],
  );
  if (!business.rows[0]) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود.');
  }

  const result = await db.query(
    `insert into reviews (business_id, user_id, rating, body)
     values ($1, $2, $3, $4)
     on conflict (business_id, user_id) do update set
       rating = excluded.rating,
       body = excluded.body,
       status = 'published',
       updated_at = now()
     returning id`,
    [businessId, userId, rating, body],
  );

  await recordReviewActivity(db, {
    actorId: userId,
    businessId,
    reviewId: result.rows[0].id,
    rating,
    excerpt: body?.slice(0, 280) ?? null,
  });

  const reviewResult = await db.query(
    `select r.id, r.rating, r.body, r.created_at, r.updated_at,
            u.id as user_id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium
     from reviews r
     join users u on u.id = r.user_id
     where r.id = $1`,
    [result.rows[0].id],
  );

  return mapReview(reviewResult.rows[0]);
}

export async function hideReview(db: Database, userId: string, reviewId: string) {
  const result = await db.query(
    `update reviews
     set status = 'hidden', updated_at = now()
     where id = $1 and user_id = $2
     returning id`,
    [reviewId, userId],
  );
  if (!result.rows[0]) {
    throw new ApiError(404, 'review_not_found', 'المراجعة غير موجودة أو لا تملكها.');
  }
  await removeReviewActivity(db, reviewId);
  return { hidden: true };
}

export async function toggleFavorite(db: Database, userId: string, businessId: string) {
  const result = await withTransaction(db, async (client) => {
    const business = await client.query(
      `select id from businesses where id = $1 and status = 'published'`,
      [businessId],
    );
    if (!business.rows[0]) {
      throw new ApiError(404, 'business_not_found', 'النشاط غير موجود.');
    }

    const existing = await client.query(
      `select 1 from favorites where user_id = $1 and business_id = $2`,
      [userId, businessId],
    );

    if (existing.rows[0]) {
      await client.query(`delete from favorites where user_id = $1 and business_id = $2`, [
        userId,
        businessId,
      ]);
      return { favorite: false };
    }

    await client.query(`insert into favorites (user_id, business_id) values ($1, $2)`, [
      userId,
      businessId,
    ]);
    return { favorite: true };
  });

  if (result.favorite) {
    await recordFavoriteActivity(db, userId, businessId);
  } else {
    await removeFavoriteActivity(db, userId, businessId);
  }

  return result;
}

export async function listPendingBusinesses(db: Database, limit = 50) {
  const result = await db.query(
    `${BUSINESS_SELECT}
     where b.status = 'pending'
     order by b.created_at asc
     limit $2`,
    [null, limit],
  );
  return result.rows.map(mapBusiness);
}

export async function approveBusiness(db: Database, id: string, adminId: string) {
  const result = await db.query(
    `update businesses
     set status = 'published', verified_at = now(), updated_at = now()
     where id = $1 and status = 'pending'
     returning id`,
    [id],
  );
  if (!result.rows[0]) {
    throw new ApiError(404, 'business_not_found', 'الاقتراح غير موجود أو تمت معالجته.');
  }
  const row = await getBusinessRow(db, id, adminId);
  if (!row) {
    throw new ApiError(500, 'business_approve_failed', 'تعذّر نشر النشاط.');
  }
  return mapBusiness(row);
}

export async function rejectBusiness(db: Database, id: string, _adminId: string) {
  const result = await db.query(
    `update businesses
     set status = 'hidden', updated_at = now()
     where id = $1 and status = 'pending'
     returning id`,
    [id],
  );
  if (!result.rows[0]) {
    throw new ApiError(404, 'business_not_found', 'الاقتراح غير موجود أو تمت معالجته.');
  }
  return { hidden: true };
}
