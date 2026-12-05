BEGIN;

CREATE TABLE IF NOT EXISTS intro (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    image_key TEXT UNIQUE NOT NULL,
    alt TEXT NOT NULL DEFAULT '' CHECK (char_length(alt) <= 1000),
    width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 2600),
    height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 2600),
    sort_order INTEGER NOT NULL CHECK (sort_order BETWEEN 1 AND 12),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT intro_sort_order_unique UNIQUE (sort_order) DEFERRABLE INITIALLY DEFERRED
);

-- Upgrade installations that already applied the earlier Intro schema.
ALTER TABLE intro
    ADD COLUMN IF NOT EXISTS alt TEXT NOT NULL DEFAULT ''
    CHECK (char_length(alt) <= 1000);

COMMIT;
