// This is the public site token from the Web Analytics snippet, not an API key.
export function cloudflareAnalyticsToken(): string | null {
    const token = process.env.CLOUDFLARE_WEB_ANALYTICS_TOKEN?.trim();
    return token && /^[a-f0-9]{32}$/i.test(token) ? token : null;
}
