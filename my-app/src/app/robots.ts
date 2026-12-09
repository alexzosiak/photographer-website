import type { MetadataRoute } from 'next';
import { getSiteOrigin } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/api/'],
            // /admin stays crawlable so search engines can read its noindex.
        },
        sitemap: `${getSiteOrigin()}/sitemap.xml`,
    };
}
