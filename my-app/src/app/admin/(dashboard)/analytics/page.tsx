import Link from 'next/link';
import { ArrowUpRight, ChartNoAxesCombined, Eye, MousePointer2, Users } from 'lucide-react';
import { requireAdminAuth } from '@/lib/adminAuth';
import { analyticsPeriod, getVercelAnalytics, type AnalyticsDimension, type Breakdown, type Report } from '@/lib/vercel-analytics';
import TrafficChart from './TrafficChart';
import RefreshAnalytics from './RefreshAnalytics';
import ExportAnalytics from './ExportAnalytics';
import styles from './page.module.scss';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Analytics' };
const format = (value: number) => value.toLocaleString('en-IE');

const panels: { dimension: AnalyticsDimension; title: string; label: string }[] = [
    { dimension: 'requestPath', title: 'Top pages', label: 'Page' },
    { dimension: 'referrerHostname', title: 'Where people find you', label: 'Source' },
    { dimension: 'country', title: 'Around the world', label: 'Country' },
    { dimension: 'deviceType', title: 'Devices', label: 'Device' },
    { dimension: 'browserName', title: 'Browsers', label: 'Browser' },
    { dimension: 'osName', title: 'Operating systems', label: 'System' },
    { dimension: 'route', title: 'Website routes', label: 'Route' },
];

function displayLabel(label: string, dimension: AnalyticsDimension): string {
    if (dimension === 'country' && /^[A-Z]{2}$/.test(label)) {
        return new Intl.DisplayNames(['en'], { type: 'region' }).of(label) || label;
    }
    if (dimension === 'deviceType' && label) return label.charAt(0).toUpperCase() + label.slice(1);
    return label;
}

function BreakdownPanel({ panel, result }: { panel: typeof panels[number]; result: Report<Breakdown[]> }) {
    const total = (result.data ?? []).reduce((sum, item) => sum + item.pageviews, 0);
    return (
        <section className={styles.panel} aria-labelledby={`report-${panel.dimension}`}>
            <h2 id={`report-${panel.dimension}`}>{panel.title}</h2>
            {result.error ? <p className={styles.reportError} role="status">{result.error}</p> : result.data?.length ? (
                <div className={styles.tableScroll}>
                    <table><caption className={styles.srOnly}>{panel.title}, sorted by page views</caption>
                        <thead><tr><th scope="col">{panel.label}</th><th scope="col">Visitors</th><th scope="col">Views</th></tr></thead>
                        <tbody>{result.data.map((row, index) => <tr key={`${row.label}-${index}`}>
                            <th scope="row"><span className={styles.rowLabel} title={row.label}>{displayLabel(row.label, panel.dimension)}</span><span className={styles.meter} aria-hidden="true"><span style={{ width: `${total ? row.pageviews / total * 100 : 0}%` }} /></span></th>
                            <td>{format(row.visitors)}</td><td>{format(row.pageviews)}</td>
                        </tr>)}</tbody>
                    </table>
                </div>
            ) : <p className={styles.emptyPanel}>No visits recorded for this period yet.</p>}
        </section>
    );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string | string[] }> }) {
    // Guard before fetching: layouts and pages can be rendered concurrently.
    await requireAdminAuth();
    if (process.env.DEPLOY_TARGET === 'cloudflare') {
        return (
            <section className={styles.page}>
                <Link href="/admin" className={styles.backLink}>← Back to dashboard</Link>
                <div className={styles.heading}>
                    <div><h1>Your audience<span>.</span></h1><p>View your website traffic in Cloudflare Web Analytics.</p></div>
                    <span className={styles.serviceBadge}><ChartNoAxesCombined size={14} aria-hidden="true" /> Cloudflare Web Analytics</span>
                </div>
                <section className={styles.setup}>
                    <h2>Website traffic</h2>
                    <p>{process.env.CLOUDFLARE_WEB_ANALYTICS_TOKEN
                        ? 'The traffic integration is configured. Reports are available in your Cloudflare dashboard.'
                        : 'Add your website in Cloudflare Web Analytics and set CLOUDFLARE_WEB_ANALYTICS_TOKEN to begin collecting visits.'}</p>
                    <a className={styles.primaryButton} href="https://dash.cloudflare.com/?to=/:account/web-analytics" target="_blank" rel="noopener noreferrer">Open Cloudflare Web Analytics <ArrowUpRight size={15} aria-hidden="true" /></a>
                </section>
            </section>
        );
    }
    const params = await searchParams;
    const days = analyticsPeriod(params.days);
    const result = await getVercelAnalytics(String(days));
    return (
        <section className={styles.page}>
            <Link href="/admin" className={styles.backLink}>← Back to dashboard</Link>
            <div className={styles.heading}>
                <div><p className={styles.eyebrow}>A LOOK BEHIND THE MOMENTS</p><h1>Your audience<span>.</span></h1><p>See how people discover your photography, and the stories they come back to.</p></div>
                <span className={styles.serviceBadge}><ChartNoAxesCombined size={14} aria-hidden="true" /> Vercel Web Analytics</span>
            </div>
            {result.status === 'not_configured' ? (
                <section className={styles.setup}>
                    <span className={styles.setupIcon}><ChartNoAxesCombined size={28} strokeWidth={1.3} aria-hidden="true" /></span>
                    <h2>Let’s get to know your audience.</h2>
                    <p>The website integration is ready. Connect your Vercel project to see real traffic here.</p>
                    <ol>
                        <li><strong>Enable Web Analytics</strong><span>Open your project in Vercel, choose Analytics, then Enable.</span></li>
                        <li><strong>Add the connection details</strong><span>Fill in <code>VERCEL_TOKEN</code> and <code>VERCEL_PROJECT_ID</code> in <code>.env.local</code>. Add <code>VERCEL_TEAM_ID</code> if your project belongs to a team. Add the same values in Vercel’s environment settings.</span></li>
                        <li><strong>Restart locally and redeploy</strong><span>Data starts collecting on the deployed production site after people visit. Previous visits cannot be recovered.</span></li>
                    </ol>
                    <p className={styles.missing}>Missing: {result.missing.join(', ')}</p>
                    <div className={styles.setupLinks}><a href="https://vercel.com/account/tokens" target="_blank" rel="noopener noreferrer" className={styles.primaryButton}>Create access token <ArrowUpRight size={15} aria-hidden="true" /></a><a href="https://vercel.com/docs/analytics/quickstart" target="_blank" rel="noopener noreferrer">Connection guide ↗</a></div>
                    <p className={styles.setupNote}>Keep the token server-side. Never use NEXT_PUBLIC_ for these values.</p>
                </section>
            ) : (
                <>
                    <div className={styles.toolbar}>
                        <nav className={styles.periods} aria-label="Analytics period">{[7, 14, 30].map((period) => <Link key={period} href={`/admin/analytics?days=${period}`} prefetch={false} aria-current={days === period ? 'page' : undefined}>Last {period} days</Link>)}</nav>
                        <div className={styles.tools}><RefreshAnalytics /><ExportAnalytics report={result} /></div>
                    </div>
                    <div className={styles.periodNote}><span>{new Date(result.since).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', timeZone: 'UTC' })} – {new Date(result.until).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })} · UTC</span><span>Production traffic · updates every 5 minutes</span></div>
                    {result.totals.error && <p className={styles.error} role="status">{result.totals.error}</p>}
                    <div className={styles.stats}>
                        <div className={styles.stat}><div><span>Visitors</span><Users size={18} strokeWidth={1.5} aria-hidden="true" /></div><strong>{result.totals.data ? format(result.totals.data.visitors) : '—'}</strong><p>Vercel’s visitor count for this period</p></div>
                        <div className={styles.stat}><div><span>Page views</span><Eye size={18} strokeWidth={1.5} aria-hidden="true" /></div><strong>{result.totals.data ? format(result.totals.data.pageviews) : '—'}</strong><p>Views across your public pages</p></div>
                        <div className={styles.stat}><div><span>Views per visitor</span><MousePointer2 size={18} strokeWidth={1.5} aria-hidden="true" /></div><strong>{result.totals.data && result.totals.data.visitors ? (result.totals.data.pageviews / result.totals.data.visitors).toFixed(1) : '—'}</strong><p>Page views divided by visitors</p></div>
                    </div>
                    {result.totals.data?.pageviews === 0 && <p className={styles.noTraffic}>No visits yet. If you have just connected analytics, enable it in Vercel and redeploy, then visit the production website.</p>}
                    <section className={styles.chartPanel} aria-label="Daily traffic">{result.daily.data === null ? <><h2>Traffic over time</h2><p className={styles.reportError} role="status">{result.daily.error}</p></> : <TrafficChart data={result.daily.data} />}</section>
                    <div className={styles.reports}>{panels.map((panel) => <BreakdownPanel key={panel.dimension} panel={panel} result={result.breakdowns[panel.dimension]} />)}</div>
                    <p className={styles.footnote}>Admin and API pages are excluded. Grouped visitor counts can overlap; period totals come directly from Vercel. CSV exports contain the reports loaded above.</p>
                </>
            )}
        </section>
    );
}
