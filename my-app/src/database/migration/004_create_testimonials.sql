BEGIN;

CREATE TABLE IF NOT EXISTS testimonials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
    text TEXT NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 10000),
    location TEXT NOT NULL CHECK (char_length(btrim(location)) BETWEEN 1 AND 200),
    image_key TEXT UNIQUE NOT NULL,
    width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 2600),
    height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 2600),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS testimonials_created_idx ON testimonials (created_at DESC, id DESC);

COMMIT;
