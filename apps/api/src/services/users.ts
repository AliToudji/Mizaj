import type { Database } from '../db.js';
import { mapPublicUser, mapUser } from '../mappers.js';
import type { TelegramUser } from '../types.js';

export async function upsertTelegramUser(db: Database, telegramUser: TelegramUser) {
  const result = await db.query(
    `insert into users (
       telegram_id, first_name, last_name, username, language_code, photo_url, is_premium
     ) values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (telegram_id) do update set
       first_name = excluded.first_name,
       last_name = excluded.last_name,
       username = excluded.username,
       language_code = excluded.language_code,
       photo_url = coalesce(excluded.photo_url, users.photo_url),
       is_premium = excluded.is_premium,
       last_seen_at = now()
     returning *, (xmax = 0) as is_new`,
    [
      String(telegramUser.id),
      telegramUser.first_name,
      telegramUser.last_name ?? null,
      telegramUser.username ?? null,
      telegramUser.language_code ?? null,
      telegramUser.photo_url ?? null,
      Boolean(telegramUser.is_premium),
    ],
  );

  const row = result.rows[0];
  return { user: row, isNew: Boolean(row.is_new) };
}

export async function getUserById(db: Database, userId: string) {
  const result = await db.query(
    `select u.*,
       (select count(*)::int from reviews r where r.user_id = u.id and r.status = 'published') as reviews_count,
       (select count(*)::int from favorites f where f.user_id = u.id) as favorites_count,
       (select count(*)::int from businesses b where b.owner_id = u.id and b.status = 'published') as businesses_count
     from users u
     where u.id = $1`,
    [userId],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

export async function listPeople(
  db: Database,
  options: { q?: string; limit: number; offset: number },
) {
  const q = options.q?.trim() ?? '';
  const result = await db.query(
    `select u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
            u.role, u.created_at,
            count(r.id)::int as reviews_count
     from users u
     left join reviews r on r.user_id = u.id and r.status = 'published'
     where (
       $1::text = '' or
       u.first_name ilike '%' || $1 || '%' or
       coalesce(u.last_name, '') ilike '%' || $1 || '%' or
       coalesce(u.username, '') ilike '%' || $1 || '%'
     )
     group by u.id
     order by u.created_at desc
     limit $2 offset $3`,
    [q, options.limit, options.offset],
  );

  const countResult = await db.query(
    `select count(*)::int as total
     from users u
     where (
       $1::text = '' or
       u.first_name ilike '%' || $1 || '%' or
       coalesce(u.last_name, '') ilike '%' || $1 || '%' or
       coalesce(u.username, '') ilike '%' || $1 || '%'
     )`,
    [q],
  );

  return {
    items: result.rows.map(mapPublicUser),
    total: Number(countResult.rows[0]?.total ?? 0),
  };
}

export async function getPerson(db: Database, userId: string) {
  const userResult = await db.query(
    `select u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
            u.role, u.created_at,
            (select count(*)::int from reviews r where r.user_id = u.id and r.status = 'published') as reviews_count
     from users u
     where u.id = $1`,
    [userId],
  );

  const row = userResult.rows[0];
  if (!row) return null;

  const reviewsResult = await db.query(
    `select r.id, r.rating, r.body, r.created_at, r.updated_at,
            u.id as user_id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
            b.id as business_id, b.name as business_name, b.slug as business_slug, b.kind as business_kind
     from reviews r
     join users u on u.id = r.user_id
     join businesses b on b.id = r.business_id
     where r.user_id = $1 and r.status = 'published'
     order by r.created_at desc
     limit 20`,
    [userId],
  );

  return {
    user: mapPublicUser(row),
    reviews: reviewsResult.rows.map((review) => ({
      id: review.id,
      rating: Number(review.rating),
      body: review.body ?? null,
      createdAt: review.created_at,
      business: {
        id: review.business_id,
        name: review.business_name,
        slug: review.business_slug,
        kind: review.business_kind,
      },
    })),
  };
}

export async function getUserRole(db: Database, userId: string) {
  const result = await db.query(`select role from users where id = $1`, [userId]);
  return result.rows[0]?.role ?? null;
}
