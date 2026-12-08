-- Ali Mizaj — catalog media, provenance, and geo fields
-- Applied after 001_init.sql.

alter table users
  add column if not exists preferred_language text not null default 'ar';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'users_preferred_language_check'
  ) then
    alter table users
      add constraint users_preferred_language_check
      check (preferred_language in ('ar', 'en'));
  end if;
end $$;

alter table businesses
  add column if not exists source text not null default 'user',
  add column if not exists source_id text,
  add column if not exists source_url text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists attribution text;

create unique index if not exists businesses_source_idx
  on businesses (source, source_id)
  where source_id is not null;

create index if not exists businesses_geo_idx
  on businesses (latitude, longitude)
  where latitude is not null and longitude is not null;

create index if not exists businesses_source_status_idx
  on businesses (source, status);

create table if not exists business_images (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  url text not null,
  source text not null default 'wikimedia',
  license text,
  attribution text,
  caption text,
  is_cover boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists business_images_url_idx
  on business_images (business_id, url);

create unique index if not exists business_images_cover_idx
  on business_images (business_id)
  where is_cover;

create index if not exists business_images_business_idx
  on business_images (business_id, sort_order, created_at);
