import 'server-only';

export type TrafficMetrics = { pageviews: number; visitors: number };
export type DailyTraffic = TrafficMetrics & { date: string };
export type AnalyticsDimension = 'requestPath' | 'route' | 'referrerHostname' | 'country' | 'deviceType' | 'browserName' | 'osName';
export type Breakdown = TrafficMetrics & { label: string };
export type Report<T> = { data: T; error: null } | { data: null; error: string };

export const ANALYTICS_DIMENSIONS: AnalyticsDimension[] = [
    'requestPath', 'route', 'referrerHostname', 'country', 'deviceType', 'browserName', 'osName',
];

export type AnalyticsResult = {
    status: 'ready';
    days: number;
    since: string;
    until: string;
    totals: Report<TrafficMetrics>;
    daily: Report<DailyTraffic[]>;
    breakdowns: Record<AnalyticsDimension, Report<Breakdown[]>>;
} | {
    status: 'not_configured';
    missing: string[];
};

export function analyticsPeriod(value: unknown): number {
    return value === '14' ? 14 : value === '30' ? 30 : 7;
}

function metrics(value: unknown): TrafficMetrics {
    if (!value || typeof value !== 'object') throw new Error('Vercel returned an unexpected response. Try again later.');
    const row = value as Record<string, unknown>;
    if (typeof row.pageviews !== 'number' || typeof row.visitors !== 'number' ||
        !Number.isFinite(row.pageviews) || !Number.isFinite(row.visitors) || row.pageviews < 0 || row.visitors < 0) {
        throw new Error('Vercel returned an unexpected response. Try again later.');
    }
    return { pageviews: row.pageviews, visitors: row.visitors };
}

function rows(value: unknown): Record<string, unknown>[] {
    if (!Array.isArray(value) || value.some((row) => !row || typeof row !== 'object')) {
        throw new Error('Vercel returned an unexpected response. Try again later.');
    }
    return value;
}

function apiError(status: number, code?: unknown): string {
    if (code === 'web_analytics_not_enabled') return 'Web Analytics is not enabled for this project. Open the project in Vercel → Analytics → Enable, then deploy the updated website.';
    if (status === 401) return 'Vercel could not authenticate. Check VERCEL_TOKEN and its expiry.';
    if (status === 403) return 'This token cannot read the project. Check its permissions and VERCEL_TEAM_ID.';
    if (status === 404) return 'Project or analytics data not found. Check VERCEL_PROJECT_ID and enable Web Analytics in Vercel.';
    if (status === 402) return 'Vercel has restricted analytics access for this project. Check your plan and usage in Vercel.';
    if (status === 429) return 'Vercel request limit reached. Wait a few minutes before refreshing.';
    if (status === 400) return 'Vercel rejected this analytics query. Check the project and its reporting window.';
    return 'Vercel Analytics is temporarily unavailable. Please try again later.';
}

async function report<T>(request: () => Promise<T>): Promise<Report<T>> {
    try { return { data: await request(), error: null }; }
    catch (error) {
        return { data: null, error: error instanceof Error ? error.message : 'Unable to load analytics.' };
    }
}

// Called only by the authenticated server page. No tokens or raw API responses
// are passed to client components, and only the documented Visits API is used.
export async function getVercelAnalytics(period: unknown, now = new Date()): Promise<AnalyticsResult> {
    const token = process.env.VERCEL_TOKEN?.trim();
    const projectId = process.env.VERCEL_PROJECT_ID?.trim();
    const teamId = process.env.VERCEL_TEAM_ID?.trim();
    const missing = [!token && 'VERCEL_TOKEN', !projectId && 'VERCEL_PROJECT_ID'].filter(Boolean) as string[];
    if (missing.length) return { status: 'not_configured', missing };

    const days = analyticsPeriod(period);
    // Daily bins and dates use UTC consistently. Include today and the previous N-1 days.
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - days + 1);
    const since = start.toISOString();
    const until = new Date(Math.floor(now.getTime() / 300_000) * 300_000).toISOString();
    // The Counts API floors `until` to UTC midnight (unlike daily aggregates).
    // Its upper bound must be the next midnight to include today's visitors.
    const countEnd = new Date(now);
    countEnd.setUTCHours(0, 0, 0, 0);
    countEnd.setUTCDate(countEnd.getUTCDate() + 1);

    async function query(kind: 'count' | 'aggregate', by?: string): Promise<unknown> {
        const url = new URL(`https://api.vercel.com/v1/query/web-analytics/visits/${kind}`);
        url.searchParams.set('projectId', projectId!);
        if (teamId) url.searchParams.set('teamId', teamId);
        url.searchParams.set('since', since);
        url.searchParams.set('until', kind === 'count' ? countEnd.toISOString() : until);
        // Exclude admin/API traffic, including any collected before this integration.
        const publicPages = "not startswith(requestPath, '/admin') and not startswith(requestPath, '/api')";
        url.searchParams.set('filter', kind === 'count' ? publicPages : `environment eq 'production' and ${publicPages}`);
        if (by) {
            url.searchParams.set('by', by);
            url.searchParams.set('limit', by === 'day' ? '31' : '10');
        }
        let response: Response;
        try {
            response = await fetch(url, {
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(12000),
                next: { revalidate: 300 },
                redirect: 'error',
            });
        } catch { throw new Error('Unable to reach Vercel Analytics. Please try again later.'); }
        if (!response.ok) {
            const failure = await response.json().catch(() => null);
            throw new Error(apiError(response.status, failure?.error?.code));
        }
        let body;
        try { body = await response.json(); }
        catch { throw new Error('Vercel returned an unexpected response. Try again later.'); }
        return body?.data;
    }

    const [totals, daily, ...groups] = await Promise.all([
        // Period uniques come from count, never by summing daily/dimension uniques.
        report(() => query('count').then(metrics)),
        report(async () => {
            const incoming = rows(await query('aggregate', 'day'));
            const byDate = new Map<string, TrafficMetrics>();
            for (const row of incoming) {
                if (typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp))) {
                    throw new Error('Vercel returned an unexpected daily report. Try again later.');
                }
                byDate.set(new Date(row.timestamp).toISOString().slice(0, 10), metrics(row));
            }
            return Array.from({ length: days }, (_, index) => {
                const day = new Date(start);
                day.setUTCDate(day.getUTCDate() + index);
                const date = day.toISOString().slice(0, 10);
                return { date, ...(byDate.get(date) ?? { pageviews: 0, visitors: 0 }) };
            });
        }),
        ...ANALYTICS_DIMENSIONS.map((dimension) => report(async () => rows(await query('aggregate', dimension)).map((row) => {
            const value = row[dimension];
            const others = row.groupId === 'others' || row.groupId === 'Others';
            const label = others ? 'Others' : typeof value === 'string' && value ? value : dimension === 'referrerHostname' ? 'Direct / unknown' : 'Unknown';
            return { label, ...metrics(row) };
        }).sort((a, b) => b.pageviews - a.pageviews))),
    ]);
    const breakdowns = Object.fromEntries(ANALYTICS_DIMENSIONS.map((dimension, index) => [dimension, groups[index]])) as Record<AnalyticsDimension, Report<Breakdown[]>>;
    return { status: 'ready', days, since, until, totals, daily, breakdowns };
}
