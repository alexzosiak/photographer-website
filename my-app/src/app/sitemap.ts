import type { MetadataRoute } from 'next';
import { getGalleries } from '@/lib/galleries';
import { getSiteOrigin } from '@/lib/site-url';

// Read the current public galleries on each request, including additions/deletions.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const origin = getSiteOrigin();
    const galleries = await getGalleries();

    return [
        ...['/', '/price', '/contact', '/portfolio'].map((path) => ({
            url: new URL(path, origin).href,
        })),
        ...galleries.map((gallery) => ({
            url: `${origin}/portfolio/${encodeURIComponent(gallery.slug)}`,
        })),
    ];
}
