-- Ali Mizaj — social graph, activity feed, and richer media metadata
-- Applied after 004_geo_engagement.sql. Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- Follow graph
-- ---------------------------------------------------------------------------
create table if not exists follows (
  follower_id uuid not null references users(id) on delete cascade,
  following_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_no_self check (follower_id <> following_id)
);

create index if not exists follows_following_idx
  on follows (following_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Activity feed
--
-- One row per meaningful public interaction. The feed joins this table with
-- `follows` so a user only sees places touched by the people they follow.
-- ---------------------------------------------------------------------------
create table if not exists activities (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references users(id) on delete cascade,
  type text not null check (type in ('review', 'favorite', 'business_created', 'follow')),
  business_id uuid references businesses(id) on delete cascade,
  review_id uuid references reviews(id) on delete cascade,
  rating smallint,
  excerpt text,
  created_at timestamptz not null default now()
);

create index if not exists activities_actor_idx
  on activities (actor_id, created_at desc);

create index if not exists activities_created_idx
  on activities (created_at desc);

create index if not exists activities_business_idx
  on activities (business_id, created_at desc);

-- One review activity per review, one favorite activity per (actor, business),
-- and one creation activity per (actor, business). The partial predicates make
-- the indexes safe for the rows that do not carry those columns.
create unique index if not exists activities_review_unique_idx
  on activities (actor_id, review_id)
  where review_id is not null;

create unique index if not exists activities_favorite_unique_idx
  on activities (actor_id, business_id)
  where type = 'favorite';

create unique index if not exists activities_created_unique_idx
  on activities (actor_id, business_id)
  where type = 'business_created';

-- Backfill the feed from the existing catalog so the first deploy is not empty.
insert into activities (actor_id, type, business_id, review_id, rating, excerpt, created_at)
select r.user_id, 'review', r.business_id, r.id, r.rating, left(coalesce(r.body, ''), 280), r.created_at
from reviews r
where r.status = 'published'
on conflict do nothing;

insert into activities (actor_id, type, business_id, created_at)
select f.user_id, 'favorite', f.business_id, f.created_at
from favorites f
on conflict do nothing;

insert into activities (actor_id, type, business_id, created_at)
select b.owner_id, 'business_created', b.id, b.created_at
from businesses b
where b.owner_id is not null and b.status = 'published'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Media provenance and ownership
-- ---------------------------------------------------------------------------
alter table business_images
  add column if not exists match_type text not null default 'category',
  add column if not exists uploaded_by uuid references users(id) on delete set null,
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists source_url text,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'business_images_match_type_check'
  ) then
    alter table business_images
      add constraint business_images_match_type_check
      check (match_type in ('exact', 'nearby', 'category', 'upload'));
  end if;
end $$;

-- Existing curated landmark photos are exact; the rest are category illustrations.
update business_images
set match_type = case
  when caption is null or caption not like 'صورة توضيحية%' then 'exact'
  else 'category'
end
where match_type = 'category' and source = 'wikimedia';

create index if not exists business_images_match_idx
  on business_images (business_id, match_type, sort_order);
