'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';

export function filterPageview(event: BeforeSendEvent): BeforeSendEvent | null {
    const url = new URL(event.url);
    if (/^\/(admin|api)(\/|$)/.test(url.pathname)) return null;
    url.search = '';
    url.hash = '';
    return { ...event, url: url.toString() };
}

export default function SiteAnalytics() {
    return <Analytics beforeSend={filterPageview} debug={false} />;
}
