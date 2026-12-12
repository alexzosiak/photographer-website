'use client';

import { useState } from 'react';
import type { DailyTraffic } from '@/lib/vercel-analytics';
import styles from './page.module.scss';

type Props = { data: DailyTraffic[]; audienceLabel?: string };
const dateLabel = (date: string) => new Date(date).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function TrafficChart({ data, audienceLabel = 'Visitors' }: Props) {
    const [metric, setMetric] = useState<'pageviews' | 'visitors'>('pageviews');
    const [selected, setSelected] = useState<string | null>(null);
    const active = data.find((day) => day.date === selected) ?? data[data.length - 1];
    const max = Math.max(1, ...data.map((day) => day[metric]));
    const format = (value: number) => value.toLocaleString('en-IE');
    return (
        <>
            <div className={styles.chartHeader}>
                <div><h2>Traffic over time</h2><p>{active ? `${dateLabel(active.date)} · ${format(active[metric])} ${metric === 'pageviews' ? 'page views' : audienceLabel.toLowerCase()}` : 'No traffic yet'}</p></div>
                <div className={styles.metricToggle} aria-label="Chart metric">
                    <button type="button" aria-pressed={metric === 'pageviews'} onClick={() => setMetric('pageviews')}>Page views</button>
                    <button type="button" aria-pressed={metric === 'visitors'} onClick={() => setMetric('visitors')}>{audienceLabel}</button>
                </div>
            </div>
            <div className={styles.chart}>
                <div className={styles.axis} aria-hidden="true"><span>{format(max)}</span><span>{format(Math.round(max / 2))}</span><span>0</span></div>
                <div className={styles.bars} role="group" aria-label={`${metric === 'pageviews' ? 'Page views' : audienceLabel} per day in UTC`}>
                    {data.map((day) => <button key={day.date} type="button" className={styles.bar} aria-pressed={day.date === active?.date}
                        onMouseEnter={() => setSelected(day.date)} onFocus={() => setSelected(day.date)} onClick={() => setSelected(day.date)}
                        aria-label={`${dateLabel(day.date)}: ${format(day[metric])} ${metric === 'pageviews' ? 'page views' : audienceLabel.toLowerCase()}`}>
                        <span style={{ height: `${day[metric] / max * 100}%` }} />
                    </button>)}
                </div>
            </div>
            <div className={styles.chartDates} aria-hidden="true"><span>{data[0] && dateLabel(data[0].date)}</span><span>{data.length > 1 && dateLabel(data[data.length - 1].date)}</span></div>
            <details className={styles.dailyTable}><summary>View daily data</summary><div className={styles.tableScroll}><table><caption className={styles.srOnly}>Daily website traffic, UTC</caption><thead><tr><th scope="col">Date (UTC)</th><th scope="col">{audienceLabel}</th><th scope="col">Page views</th></tr></thead><tbody>{data.map((day) => <tr key={day.date}><th scope="row">{dateLabel(day.date)}</th><td>{format(day.visitors)}</td><td>{format(day.pageviews)}</td></tr>)}</tbody></table></div></details>
        </>
    );
}
