import type { Database } from '../db.js';
import { withTransaction } from '../db.js';
import { ApiError } from '../errors.js';
import { mapActivity, mapPublicUser } from '../mappers.js';

const ACTIVITY_COLUMNS = `
  a.id, a.type, a.rating, a.excerpt, a.created_at,
  u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
  u.role, u.created_at as user_created_at,
  (select count(*)::int from reviews ur
   where ur.user_id = u.id and ur.status = 'published') as reviews_count,
  b.id as business_id, b.name as business_name, b.slug as business_slug,
  b.kind as business_kind, b.category as business_category, b.city as business_city,
  coalesce(s.rating, 0)::float8 as business_rating,
  coalesce(s.review_count, 0)::int as business_review_count,
  ci.url as business_cover_url
`;

const ACTIVITY_FROM = `
  from activities a
  join users u on u.id = a.actor_id
  join businesses b on b.id = a.business_id and b.status = 'published'
  left join business_stats s on s.id = b.id
  left join lateral (
    select bi.url
    from business_images bi
    where bi.business_id = b.id and bi.is_cover = true
    order by bi.sort_order asc, bi.created_at asc
    limit 1
  ) ci on true
`;

const ACTIVITY_SELECT = `select ${ACTIVITY_COLUMNS} ${ACTIVITY_FROM}`;

/** Latest activity per actor on one business, used as social proof on details. */
export async function getBusinessFollowedActivity(
  db: Database,
  businessId: string,
  viewerId: string,
  limit = 5,
) {
  const result = await db.query(
    `select * from (
       select ${ACTIVITY_COLUMNS},
              row_number() over (
                partition by a.actor_id order by a.created_at desc, a.id desc
              ) as rn
       ${ACTIVITY_FROM}
       join follows f on f.following_id = a.actor_id and f.follower_id = $2
       where a.business_id = $1 and a.actor_id <> $2
     ) ranked
     where rn = 1
     order by created_at desc
     limit $3`,
    [businessId, viewerId, Math.min(Math.max(limit, 1), 20)],
  );

  return result.rows.map(mapActivity);
}

/** One user's public interactions, newest first. */
export async function getPersonActivities(
  db: Database,
  userId: string,
  limit = 30,
) {
  const result = await db.query(
    `${ACTIVITY_SELECT}
     where a.actor_id = $1
     order by a.created_at desc
     limit $2`,
    [userId, Math.min(Math.max(limit, 1), 50)],
  );
  return result.rows.map(mapActivity);
}

/** Feed of places touched by the people the viewer follows. */
export async function getFollowingFeed(
  db: Database,
  viewerId: string,
  limit = 20,
  offset = 0,
) {
  const [items, count] = await Promise.all([
    db.query(
      `${ACTIVITY_SELECT}
       join follows f on f.following_id = a.actor_id and f.follower_id = $1
       where a.actor_id <> $1
       order by a.created_at desc, a.id desc
       limit $2 offset $3`,
      [viewerId, Math.min(Math.max(limit, 1), 50), Math.max(offset, 0)],
    ),
    db.query(
      `select count(*)::int as total
       from activities a
       join follows f on f.following_id = a.actor_id and f.follower_id = $1
       join businesses b on b.id = a.business_id and b.status = 'published'
       where a.actor_id <> $1`,
      [viewerId],
    ),
  ]);

  return {
    items: items.rows.map(mapActivity),
    total: Number(count.rows[0]?.total ?? 0),
  };
}

export async function toggleFollow(
  db: Database,
  followerId: string,
  followingId: string,
) {
  if (followerId === followingId) {
    throw new ApiError(400, 'cannot_follow_self', 'لا يمكنك متابعة نفسك.');
  }

  return withTransaction(db, async (client) => {
    const target = await client.query(
      `select id from users where id = $1 and status = 'active'`,
      [followingId],
    );
    if (!target.rows[0]) {
      throw new ApiError(404, 'user_not_found', 'المستخدم غير موجود.');
    }

    const existing = await client.query(
      `select 1 from follows where follower_id = $1 and following_id = $2`,
      [followerId, followingId],
    );

    let following: boolean;
    if (existing.rows[0]) {
      await client.query(
        `delete from follows where follower_id = $1 and following_id = $2`,
        [followerId, followingId],
      );
      following = false;
    } else {
      await client.query(
        `insert into follows (follower_id, following_id) values ($1, $2)
         on conflict do nothing`,
        [followerId, followingId],
      );
      following = true;
    }

    const count = await client.query(
      `select count(*)::int as total from follows where following_id = $1`,
      [followingId],
    );

    return {
      following,
      followersCount: Number(count.rows[0]?.total ?? 0),
    };
  });
}

const PEOPLE_SELECT = `
  select u.id, u.first_name, u.last_name, u.username, u.photo_url, u.is_premium,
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
         ) as is_following,
         exists(
           select 1 from follows f
           where f.follower_id = u.id and f.following_id = $1::uuid
         ) as follows_you
  from users u
`;

export async function listFollowers(
  db: Database,
  userId: string,
  viewerId: string | null,
  limit: number,
  offset: number,
) {
  const [items, count] = await Promise.all([
    db.query(
      `${PEOPLE_SELECT}
       join follows rel on rel.follower_id = u.id
       where rel.following_id = $2
       order by rel.created_at desc
       limit $3 offset $4`,
      [viewerId, userId, limit, offset],
    ),
    db.query(`select count(*)::int as total from follows where following_id = $1`, [userId]),
  ]);

  return {
    items: items.rows.map(mapPublicUser),
    total: Number(count.rows[0]?.total ?? 0),
  };
}

export async function listFollowing(
  db: Database,
  userId: string,
  viewerId: string | null,
  limit: number,
  offset: number,
) {
  const [items, count] = await Promise.all([
    db.query(
      `${PEOPLE_SELECT}
       join follows rel on rel.following_id = u.id
       where rel.follower_id = $2
       order by rel.created_at desc
       limit $3 offset $4`,
      [viewerId, userId, limit, offset],
    ),
    db.query(`select count(*)::int as total from follows where follower_id = $1`, [userId]),
  ]);

  return {
    items: items.rows.map(mapPublicUser),
    total: Number(count.rows[0]?.total ?? 0),
  };
}

export async function getFollowCounts(db: Database, userId: string) {
  const result = await db.query(
    `select
       (select count(*)::int from follows where following_id = $1) as followers_count,
       (select count(*)::int from follows where follower_id = $1) as following_count`,
    [userId],
  );
  return {
    followersCount: Number(result.rows[0]?.followers_count ?? 0),
    followingCount: Number(result.rows[0]?.following_count ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Activity writers
// ---------------------------------------------------------------------------

export async function recordReviewActivity(
  db: Database,
  input: {
    actorId: string;
    businessId: string;
    reviewId: string;
    rating: number;
    excerpt: string | null;
  },
) {
  await db.query(
    `insert into activities (actor_id, type, business_id, review_id, rating, excerpt)
     values ($1, 'review', $2, $3, $4, $5)
     on conflict (actor_id, review_id) where review_id is not null
     do update set
       rating = excluded.rating,
       excerpt = excluded.excerpt,
       created_at = now()`,
    [input.actorId, input.businessId, input.reviewId, input.rating, input.excerpt],
  );
}

export async function removeReviewActivity(db: Database, reviewId: string) {
  await db.query(`delete from activities where review_id = $1`, [reviewId]);
}

export async function recordFavoriteActivity(
  db: Database,
  actorId: string,
  businessId: string,
) {
  await db.query(
    `insert into activities (actor_id, type, business_id)
     values ($1, 'favorite', $2)
     on conflict (actor_id, business_id) where type = 'favorite' do nothing`,
    [actorId, businessId],
  );
}

export async function removeFavoriteActivity(
  db: Database,
  actorId: string,
  businessId: string,
) {
  await db.query(
    `delete from activities
     where actor_id = $1 and business_id = $2 and type = 'favorite'`,
    [actorId, businessId],
  );
}

export async function recordBusinessCreatedActivity(
  db: Database,
  actorId: string,
  businessId: string,
  excerpt: string | null,
) {
  await db.query(
    `insert into activities (actor_id, type, business_id, excerpt)
     values ($1, 'business_created', $2, $3)
     on conflict (actor_id, business_id) where type = 'business_created' do nothing`,
    [actorId, businessId, excerpt],
  );
}
