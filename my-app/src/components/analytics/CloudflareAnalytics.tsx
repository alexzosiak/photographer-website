import Script from 'next/script';
import { cloudflareAnalyticsToken } from '@/lib/cloudflare-analytics';

export default function CloudflareAnalytics() {
    const token = cloudflareAnalyticsToken();
    if (!token || process.env.NODE_ENV !== 'production') return null;
    return <Script
        id="cloudflare-web-analytics"
        src="https://static.cloudflareinsights.com/beacon.min.js"
        strategy="afterInteractive"
        data-cf-beacon={JSON.stringify({ token, spa: true })}
    />;
}
