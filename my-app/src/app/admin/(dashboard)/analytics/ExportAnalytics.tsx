'use client';

import { Download } from 'lucide-react';
import type { AnalyticsResult } from '@/lib/vercel-analytics';
import styles from './page.module.scss';

// Neutralize spreadsheet formulas in page paths/referrers before CSV export.
export function csvCell(value: string | number) {
    let text = String(value);
    if (typeof value === 'string' && /^[\s]*[=+@\-\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
}

export default function ExportAnalytics({ report, audienceLabel = 'Visitors' }: { report: Extract<AnalyticsResult, { status: 'ready' }>; audienceLabel?: string }) {
    function download() {
        const lines: (string | number)[][] = [['Report', 'Value / UTC date', audienceLabel, 'Page views']];
        if (report.totals.data) lines.push(['Total', `${report.since} to ${report.until}`, report.totals.data.visitors, report.totals.data.pageviews]);
        for (const day of report.daily.data ?? []) lines.push(['Daily', day.date, day.visitors, day.pageviews]);
        for (const [dimension, result] of Object.entries(report.breakdowns)) {
            for (const row of result.data ?? []) lines.push([dimension, row.label, row.visitors, row.pageviews]);
        }
        const csv = '\uFEFF' + lines.map((row) => row.map(csvCell).join(',')).join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `website-analytics-${report.days}-days-${report.until.slice(0, 10)}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    const available = report.totals.data || report.daily.data || Object.values(report.breakdowns).some((item) => item.data);
    return <button type="button" className={styles.secondaryButton} onClick={download} disabled={!available}><Download size={15} aria-hidden="true" /> Export CSV</button>;
}
