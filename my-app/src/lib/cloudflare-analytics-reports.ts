import 'server-only';
import { analyticsPeriod, type AnalyticsResult, type AnalyticsDimension, type TrafficMetrics, type Breakdown, type DailyTraffic, type Report } from '@/lib/vercel-analytics';

const dimensions = {
    requestPath: 'requestPath', referrerHostname: 'refererHost', country: 'countryName',
    deviceType: 'deviceType', browserName: 'userAgentBrowser', osName: 'userAgentOS',
} as const;
const invalid = 'Cloudflare returned an unexpected analytics response. Please try again later.';
const unavailable = 'Cloudflare Analytics is temporarily unavailable. Please try again later.';
// Store completed reports only: in-flight I/O must stay within its Worker request.
const cache = new Map<string, { expires: number; result: AnalyticsResult }>();

function apiError(status: number, message = ''): string {
    if (status === 401 || /unauthorized|authentication/i.test(message)) return 'Cloudflare could not authenticate. Check the analytics API token and its expiry.';
    if (status === 403 || /permission|access|not authorized/i.test(message)) return 'This token cannot read analytics. Grant Account Analytics Read for this Cloudflare account.';
    if (status === 429 || /rate limit|quota|too many/i.test(message)) return 'Cloudflare request limit reached. Wait a few minutes before refreshing.';
    if (/time range|time interval|duration|older than/i.test(message)) return 'Cloudflare cannot report this date range. Try a shorter period.';
    return unavailable;
}

function object(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(invalid);
    return value as Record<string, unknown>;
}

function rows(value: unknown): Record<string, unknown>[] {
    if (!Array.isArray(value)) throw new Error(invalid);
    return value.map(object);
}

function metrics(row: Record<string, unknown>): TrafficMetrics {
    const visits = object(row.sum).visits;
    if (typeof row.count !== 'number' || typeof visits !== 'number' ||
        !Number.isFinite(row.count) || !Number.isFinite(visits) || row.count < 0 || visits < 0) throw new Error(invalid);
    // Shared presentation key; Cloudflare values are visits, never unique people.
    return { pageviews: row.count, visitors: visits };
}

export async function getCloudflareAnalytics(period: unknown, now = new Date()): Promise<AnalyticsResult> {
    const token = process.env.CLOUDFLARE_ANALYTICS_API_TOKEN?.trim();
    const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    let host: string | undefined;
    try { host = new URL(process.env.SITE_URL || '').hostname; } catch { /* Report missing configuration below. */ }
    const missing = [!token && 'CLOUDFLARE_ANALYTICS_API_TOKEN', !account && 'CLOUDFLARE_ACCOUNT_ID', !host && 'SITE_URL'].filter(Boolean) as string[];
    if (missing.length) return { status: 'not_configured', missing };
    const days = analyticsPeriod(period);
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - days + 1);
    const since = start.toISOString();
    const until = new Date(Math.floor(now.getTime() / 300_000) * 300_000).toISOString();
    const cacheKey = JSON.stringify([account, host, token, since, until]);
    const cached = cache.get(cacheKey);
    if (cached && cached.expires > now.getTime()) return cached.result;
    for (const [key, entry] of cache) if (entry.expires <= now.getTime()) cache.delete(key);
    const filter = {
        datetime_geq: since, datetime_lt: until, requestHost: host, bot: 0,
        AND: [{ requestPath_neq: '/admin' }, { requestPath_notlike: '/admin/%' },
            { requestPath_neq: '/api' }, { requestPath_notlike: '/api/%' }],
    };
    const selection = 'count sum { visits }';
    const query = `query WebsiteAnalytics($account: string!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
        viewer { accounts(filter: { accountTag: $account }) {
            totals: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $filter) { ${selection} }
            daily: rumPageloadEventsAdaptiveGroups(limit: 31, filter: $filter, orderBy: [date_ASC]) { ${selection} dimensions { date } }
            ${Object.entries(dimensions).map(([alias, dimension]) => `${alias}: rumPageloadEventsAdaptiveGroups(limit: 10, filter: $filter, orderBy: [count_DESC]) { ${selection} dimensions { ${dimension} } }`).join('\n')}
        } }
    }`;
    let data: Record<string, unknown> = {};
    let errors: { message?: string; path?: unknown[] }[] = [];
    let failure: string | null = null;
    try {
        const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
            method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, variables: { account, filter } }),
            signal: AbortSignal.timeout(15000), cache: 'no-store', redirect: 'manual',
        });
        if (!response.ok) {
            console.error('Cloudflare analytics HTTP failure:', response.status);
            failure = apiError(response.status);
        }
        else {
            const body = object(await response.json());
            if (body.errors != null) errors = rows(body.errors) as typeof errors;
            if (errors.length) console.error('Cloudflare analytics GraphQL failure:', errors.map(error => apiError(200, typeof error.message === 'string' ? error.message : '')));
            if (body.data == null && errors.length) failure = apiError(200, typeof errors[0].message === 'string' ? errors[0].message : '');
            else {
                const accounts = rows(object(object(body.data).viewer).accounts);
                if (accounts.length !== 1) failure = 'No analytics account was returned. Check the account ID and token resource permissions.';
                else data = accounts[0];
            }
        }
    } catch (error) {
        // Request headers and provider response bodies are never logged.
        console.error('Cloudflare analytics fetch failure:', error instanceof Error ? error.name : 'Unknown error');
        failure = error instanceof Error && error.message === invalid ? invalid : unavailable;
    }
    const aliases = ['totals', 'daily', ...Object.keys(dimensions)];
    function report<T>(alias: string, parse: (value: unknown) => T): Report<T> {
        if (failure) return { data: null, error: failure };
        const error = errors.find(error => !Array.isArray(error.path) || !error.path.some(part => aliases.includes(String(part))) || error.path.includes(alias));
        if (error) return { data: null, error: apiError(200, typeof error.message === 'string' ? error.message : '') };
        try { return { data: parse(data[alias]), error: null }; }
        catch { return { data: null, error: invalid }; }
    }
    const totals = report('totals', value => {
        const incoming = rows(value);
        if (incoming.length > 1) throw new Error(invalid);
        return incoming.length ? metrics(incoming[0]) : { visitors: 0, pageviews: 0 };
    });
    const daily = report<DailyTraffic[]>('daily', value => {
        const byDate = new Map<string, TrafficMetrics>();
        for (const row of rows(value)) {
            const date = object(row.dimensions).date;
            if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
                date < since.slice(0, 10) || date > until.slice(0, 10) || byDate.has(date)) throw new Error(invalid);
            byDate.set(date, metrics(row));
        }
        return Array.from({ length: days }, (_, index) => {
            const day = new Date(start);
            day.setUTCDate(day.getUTCDate() + index);
            const date = day.toISOString().slice(0, 10);
            return { date, ...(byDate.get(date) ?? { visitors: 0, pageviews: 0 }) };
        });
    });
    const breakdowns = Object.fromEntries(Object.entries(dimensions).map(([alias, dimension]) => [alias,
        report<Breakdown[]>(alias, value => rows(value).map(row => {
            const label = object(row.dimensions)[dimension];
            if (typeof label !== 'string') throw new Error(invalid);
            return { ...metrics(row), label: alias === 'requestPath' ? label.split(/[?#]/)[0] || '/' : label || (alias === 'referrerHostname' ? 'Direct / unknown' : 'Unknown') };
        }).sort((a, b) => b.pageviews - a.pageviews)),
    ])) as Record<AnalyticsDimension, Report<Breakdown[]>>;
    breakdowns.route = { data: null, error: 'Framework route reports are not provided by Cloudflare.' };
    const result: AnalyticsResult = { status: 'ready', days, since, until, totals, daily, breakdowns };
    if (!totals.error && !daily.error && Object.keys(dimensions).every(key => !breakdowns[key as AnalyticsDimension].error)) {
        if (cache.size >= 12) cache.delete(cache.keys().next().value!);
        cache.set(cacheKey, { expires: Date.parse(until) + 300_000, result });
    }
    return result;
}
