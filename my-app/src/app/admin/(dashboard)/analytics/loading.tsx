import styles from './page.module.scss';

export default function LoadingAnalytics() {
    return <section className={styles.page} aria-busy="true"><div className={styles.heading}><div><p className={styles.eyebrow}>A LOOK BEHIND THE MOMENTS</p><h1>Your audience<span>.</span></h1></div></div><div className={styles.panel}><h2>Loading your analytics…</h2><p className={styles.emptyPanel} role="status">Connecting to Vercel Web Analytics.</p></div></section>;
}
