import Link from 'next/link';
import { getIntroPhotos } from '@/lib/intro';
import IntroManager from './IntroManager';
import styles from './page.module.scss';

export const dynamic = 'force-dynamic';

export default async function IntroPage() {
    const photos = await getIntroPhotos();
    return (
        <section className={styles.page}>
            <Link href="/admin" className={styles.backLink}>← Back to dashboard</Link>
            <h1>Intro photos</h1>
            <p className={styles.description}>Manage up to 12 photos shown in the Intro section on the home page.</p>
            <IntroManager photos={photos} publicUrl={process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL || ''} />
        </section>
    );
}
