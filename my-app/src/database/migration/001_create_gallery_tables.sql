
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS galleries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  slug TEXT UNIQUE NOT NULL CHECK (length(trim(slug)) > 0),
  cover_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id UUID NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
  preview_key TEXT UNIQUE NOT NULL,
  display_key TEXT UNIQUE NOT NULL,
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 2600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 2600),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (preview_key <> display_key)
);

CREATE INDEX IF NOT EXISTS photos_gallery_order_idx ON photos (gallery_id, sort_order, created_at, id);

COMMIT;
