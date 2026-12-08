-- Ali Mizaj — add the missing users.updated_at column
-- 001_init.sql attaches users_set_updated_at to users, but older databases
-- created from the previous version of 001 lack the column. The trigger
-- then fails every users UPDATE (including Telegram sign-in) with
-- `record "new" has no field "updated_at"`.

alter table users
  add column if not exists updated_at timestamptz not null default now();

update users
set updated_at = greatest(created_at, last_seen_at)
where updated_at is null;
