BEGIN;

ALTER TABLE galleries ADD COLUMN IF NOT EXISTS sort_order INTEGER;

-- Preserve the existing newest-first order on first application. Reruns keep
-- every saved position; no gallery, photo or storage key is removed or changed.
WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at DESC, id ASC)::INTEGER AS position
    FROM galleries
)
UPDATE galleries AS gallery
SET sort_order = ranked.position
FROM ranked
WHERE gallery.id = ranked.id AND gallery.sort_order IS NULL;

-- Newly created albums appear first until the next manual reorder.
ALTER TABLE galleries ALTER COLUMN sort_order SET DEFAULT 0;
ALTER TABLE galleries ALTER COLUMN sort_order SET NOT NULL;
CREATE INDEX IF NOT EXISTS galleries_sort_order_idx ON galleries (sort_order, created_at DESC, id);

COMMIT;
