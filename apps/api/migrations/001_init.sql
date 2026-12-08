-- Ali Mizaj — initial schema
-- PostgreSQL 16

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique,
  first_name text not null,
  last_name text,
  username text,
  language_code text,
  photo_url text,
  is_premium boolean not null default false,
  role text not null default 'user' check (role in ('user', 'owner', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id) on delete set null,
  kind text not null check (kind in ('store', 'place', 'service')),
  name text not null,
  slug text not null unique,
  category text not null,
  description text,
  city text,
  address text,
  contacts jsonb not null default '{}'::jsonb check (jsonb_typeof(contacts) = 'object'),
  opening_hours text,
  status text not null default 'published' check (status in ('pending', 'published', 'hidden', 'deleted')),
  verified_at timestamptz,
  views_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text,
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table if not exists favorites (
  user_id uuid not null references users(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references users(id) on delete set null,
  target_type text not null check (target_type in ('business', 'review', 'user')),
  target_id uuid not null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'rejected')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists users_username_idx on users (lower(username));
create index if not exists users_name_trgm_idx
  on users using gin ((first_name || ' ' || coalesce(last_name, '')) gin_trgm_ops);

create index if not exists businesses_kind_status_idx on businesses (kind, status);
create index if not exists businesses_category_idx on businesses (category);
create index if not exists businesses_city_idx on businesses (city);
create index if not exists businesses_owner_idx on businesses (owner_id);
create index if not exists businesses_search_trgm_idx
  on businesses using gin (
    (name || ' ' || coalesce(description, '') || ' ' || category || ' ' || coalesce(city, ''))
    gin_trgm_ops
  );

create index if not exists reviews_business_idx on reviews (business_id) where status = 'published';
create index if not exists reviews_user_idx on reviews (user_id) where status = 'published';
create index if not exists favorites_user_idx on favorites (user_id);
create index if not exists reports_status_idx on reports (status, created_at desc);

create or replace view business_stats as
select
  b.id,
  coalesce(avg(r.rating)::numeric(3, 2), 0) as rating,
  count(r.id)::int as review_count
from businesses b
left join reviews r on r.business_id = b.id and r.status = 'published'
group by b.id;

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_set_updated_at on users;
create trigger users_set_updated_at
before update on users
for each row execute function set_updated_at();

drop trigger if exists businesses_set_updated_at on businesses;
create trigger businesses_set_updated_at
before update on businesses
for each row execute function set_updated_at();

drop trigger if exists reviews_set_updated_at on reviews;
create trigger reviews_set_updated_at
before update on reviews
for each row execute function set_updated_at();
