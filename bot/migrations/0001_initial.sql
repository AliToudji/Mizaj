-- Initial schema for the Mizaj Telegram bot.
-- This migration is applied once and recorded in schema_migrations.
-- Never edit it after it has been applied to a shared database; add 0002+.

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    telegram_id BIGINT NOT NULL UNIQUE,
    username TEXT,
    first_name TEXT NOT NULL,
    last_name TEXT,
    language_code TEXT,
    is_premium BOOLEAN NOT NULL DEFAULT FALSE,
    is_bot BOOLEAN NOT NULL DEFAULT FALSE,
    allows_write_to_pm BOOLEAN NOT NULL DEFAULT FALSE,
    photo_url TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'ar'
        CHECK (preferred_language IN ('ar', 'en')),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'pending', 'banned')),
    role TEXT NOT NULL DEFAULT 'user'
        CHECK (role IN ('user', 'admin')),
    last_init_data_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_status_idx ON users (status);
CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at DESC);

CREATE TABLE IF NOT EXISTS works (
    id BIGSERIAL PRIMARY KEY,
    owner_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 2000),
    category TEXT,
    city TEXT,
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS works_owner_idx ON works (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS works_status_idx ON works (status);

CREATE TABLE IF NOT EXISTS posts (
    id BIGSERIAL PRIMARY KEY,
    author_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
    status TEXT NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published', 'hidden')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS posts_author_idx ON posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_status_idx ON posts (status);

CREATE TABLE IF NOT EXISTS ratings (
    id BIGSERIAL PRIMARY KEY,
    work_id BIGINT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
    from_user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    to_user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
    comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ratings_one_per_user_work UNIQUE (work_id, from_user_id),
    CONSTRAINT ratings_no_self_rating CHECK (from_user_id <> to_user_id)
);

CREATE INDEX IF NOT EXISTS ratings_to_user_idx ON ratings (to_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ratings_from_user_idx ON ratings (from_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS works_set_updated_at ON works;
CREATE TRIGGER works_set_updated_at
    BEFORE UPDATE ON works
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS posts_set_updated_at ON posts;
CREATE TRIGGER posts_set_updated_at
    BEFORE UPDATE ON posts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE VIEW user_stats AS
SELECT
    u.id AS user_id,
    u.telegram_id,
    (SELECT count(*) FROM works w
        WHERE w.owner_id = u.id AND w.status <> 'archived')::int AS works_count,
    (SELECT count(*) FROM posts p
        WHERE p.author_id = u.id AND p.status <> 'hidden')::int AS posts_count,
    (SELECT count(*) FROM ratings r
        WHERE r.from_user_id = u.id)::int AS ratings_given,
    (SELECT count(*) FROM ratings r
        WHERE r.to_user_id = u.id)::int AS ratings_received,
    COALESCE(
        (SELECT round(avg(r.score)::numeric, 2) FROM ratings r
            WHERE r.to_user_id = u.id),
        0
    )::float8 AS average_rating,
    (SELECT count(*) FROM users)::int AS total_users
FROM users u;
