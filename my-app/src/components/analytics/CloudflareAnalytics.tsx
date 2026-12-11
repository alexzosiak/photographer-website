import Script from 'next/script';

export default function CloudflareAnalytics() {
    const token = process.env.CLOUDFLARE_WEB_ANALYTICS_TOKEN?.trim();
    if (!token || process.env.NODE_ENV !== 'production') return null;
    return <Script
        id="cloudflare-web-analytics"
        src="https://static.cloudflareinsights.com/beacon.min.js"
        strategy="afterInteractive"
        data-cf-beacon={JSON.stringify({ token, spa: true })}
    />;
}
