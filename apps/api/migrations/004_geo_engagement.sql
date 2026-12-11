-- Ali Mizaj — geo search indexes and engagement tracking
-- Applied after 003_users_updated_at.sql. Idempotent: safe to re-run on an
-- existing database.

-- Deduplicated view tracking. One row per (business, viewer, day) so that
-- businesses.views_count can only grow once per viewer per day.
create table if not exists business_views (
  business_id uuid not null references businesses(id) on delete cascade,
  viewer_key text not null,
  viewed_on date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (business_id, viewer_key, viewed_on)
);

create index if not exists business_views_business_idx
  on business_views (business_id, viewed_on desc);

-- Map queries always filter on published + non-null coordinates, so the
-- planner gets a much smaller index than businesses_geo_idx.
create index if not exists businesses_published_geo_idx
  on businesses (latitude, longitude)
  where status = 'published' and latitude is not null and longitude is not null;

-- Nearby / cluster filtering narrows by kind and category inside the geo
-- bounding box; this partial index keeps those lookups off the heap.
create index if not exists businesses_published_kind_category_idx
  on businesses (kind, category)
  where status = 'published';

-- Moderation queues read reports by target.
create index if not exists reports_target_idx
  on reports (target_type, target_id);
