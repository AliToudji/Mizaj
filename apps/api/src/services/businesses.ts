import { randomBytes } from 'node:crypto';
import type { Database } from '../db.js';
import { withTransaction } from '../db.js';
import { ApiError } from '../errors.js';
import { mapBusiness, mapPublicUser, mapReview } from '../mappers.js';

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
}

const BUSINESS_SELECT = `
  select b.id, b.owner_id, b.kind, b.name, b.slug, b.category, b.description,
         b.city, b.address, b.contacts, b.opening_hours, b.verified_at,
         b.views_count, b.created_at, b.updated_at,
         coalesce(s.rating, 0)::float8 as rating,
         coalesce(s.review_count, 0)::int as review_count,
         (f.user_id is not null) as is_favorite,
         ou.first_name as owner_first_name, ou.last_name as owner_last_name,
         ou.username as owner_username, ou.photo_url as owner_photo_url
  from businesses b
  left join business_stats s on s.id = b.id
  left join favorites f on f.business_id = b.id and f.user_id = $1::uuid
  left join users ou on ou.id = b.owner_id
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

async function getBusinessRow(db: Database, idOrSlug: string, userId?: string | null) {
  const result = await db.query(
    `${BUSINESS_SELECT}
     where (b.id::text = $2 or b.slug = $2) and b.status = 'published'
     limit 1`,
    [userId ?? null, idOrSlug],
  );
  return result.rows[0] ?? null;
}

export async function getBusiness(db: Database, idOrSlug: string, userId?: string | null) {
  const row = await getBusinessRow(db, idOrSlug, userId);
  if (!row) {
    throw new ApiError(404, 'business_not_found', 'النشاط غير موجود أو لم يعد منشورًا.');
  }

  await db.query('update businesses set views_count = views_count + 1 where id = $1', [row.id]);

  const reviewsResult = await db.query(
    `select r.id, r.rating, r.body, r.created_at, r.updated_at,
            u.id as user_id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium
     from reviews r
     join users u on u.id = r.user_id
     where r.business_id = $1 and r.status = 'published'
     order by r.created_at desc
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

  let myReview = null;
  if (userId) {
    const myReviewResult = await db.query(
      `select r.id, r.rating, r.body, r.created_at, r.updated_at,
              u.id as user_id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium
       from reviews r
       join users u on u.id = r.user_id
       where r.business_id = $1 and r.user_id = $2 and r.status = 'published'
       limit 1`,
      [row.id, userId],
    );
    myReview = myReviewResult.rows[0] ? mapReview(myReviewResult.rows[0]) : null;
  }

  return {
    business: mapBusiness(row),
    reviews: reviewsResult.rows.map(mapReview),
    distribution: distributionResult.rows.map((item) => ({
      rating: Number(item.rating),
      count: Number(item.count),
    })),
    myReview,
  };
}

export async function getHome(db: Database, userId?: string | null) {
  const [latest, topRated, places, categories, stats, people] = await Promise.all([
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
              u.role, u.created_at, count(r.id)::int as reviews_count
       from users u
       left join reviews r on r.user_id = u.id and r.status = 'published'
       group by u.id
       order by u.created_at desc
       limit 6`,
    ),
  ]);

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

export async function createBusiness(db: Database, userId: string, input: BusinessInput) {
  const result = await db.query(
    `insert into businesses (
       owner_id, kind, name, slug, category, description, city, address, contacts, opening_hours
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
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
    ],
  );

  const row = await getBusinessRow(db, result.rows[0].id, userId);
  if (!row) {
    throw new ApiError(500, 'business_create_failed', 'تعذّر إنشاء النشاط.');
  }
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
  return { hidden: true };
}

export async function toggleFavorite(db: Database, userId: string, businessId: string) {
  return withTransaction(db, async (client) => {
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
}
