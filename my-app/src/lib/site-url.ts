export function getSiteOrigin(): string {
    const siteUrl = process.env.SITE_URL;

    if (!siteUrl) {
        throw new Error('SITE_URL is required to generate sitemap.xml and robots.txt');
    }

    const url = new URL(siteUrl);
    if (!['https:', 'http:'].includes(url.protocol)) {
        throw new Error('SITE_URL must be an HTTP or HTTPS URL');
    }

    return url.origin;
}
