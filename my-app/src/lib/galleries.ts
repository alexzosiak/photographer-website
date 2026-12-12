import { pool } from '@/lib/db';

export type GalleryListItem = {
    id: string;
    title: string;
    slug: string;
    cover_key: string | null;
    coverUrl: string | null;
};

export type GalleryDetails = {
    id: string;
    title: string;
    slug: string;
    cover_key: string | null;
};

export type GalleryPhoto = {
    id: string;
    alt: string;
    sort_order: number;
    preview_key: string;
    display_key: string;
    width: number;
    height: number;
};

function getPublicR2Url() {
    return (
        process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL || ''
    );
}

export async function getGalleries(): Promise<GalleryListItem[]> {
    const result = await pool.query(`
    SELECT
      g.id,
      g.title,
      g.slug,
      g.cover_key,
      g.created_at
    FROM galleries g
    ORDER BY g.sort_order ASC, g.created_at DESC, g.id ASC;
  `);

    const publicR2Url = getPublicR2Url();

    return result.rows.map((gallery) => ({
        ...gallery,
        coverUrl:
            gallery.cover_key && publicR2Url
                ? `${publicR2Url}/${gallery.cover_key}`
                : null,
    }));
}

export async function getGalleryBySlug(slug: string): Promise<{
    gallery: GalleryDetails;
    photos: GalleryPhoto[];
} | null> {
    const galleryResult = await pool.query(
        `
    SELECT *
    FROM galleries
    WHERE slug = $1
    `,
        [slug],
    );

    if (galleryResult.rows.length === 0) {
        return null;
    }

    const gallery = galleryResult.rows[0];

    const photosResult = await pool.query(
        `
    SELECT *
    FROM photos
    WHERE gallery_id = $1
    ORDER BY sort_order ASC, created_at ASC, id ASC
    `,
        [gallery.id],
    );

    return {
        gallery,
        photos: photosResult.rows,
    };
}

export async function getGalleryById(id: string): Promise<{
    gallery: GalleryDetails;
    photos: GalleryPhoto[];
} | null> {
    const galleryResult = await pool.query(
        `
    SELECT * FROM galleries WHERE id = $1
    `,
        [id],
    );

    if (galleryResult.rows.length === 0) {
        return null;
    }

    const photosResult = await pool.query(
        `
    SELECT *
    FROM photos
    WHERE gallery_id = $1
    ORDER BY sort_order ASC, created_at ASC, id ASC
    `,
        [id],
    );

    return {
        gallery: galleryResult.rows[0],
        photos: photosResult.rows,
    };
}
