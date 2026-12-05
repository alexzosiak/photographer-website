import Link from 'next/link';
import { getTestimonials } from '@/lib/testimonials';
import TestimonialsManager from './TestimonialsManager';
import styles from './page.module.scss';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Testimonials' };

export default async function TestimonialsPage() {
    const testimonials = await getTestimonials();
    const publicUrl = process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '';
    return (
        <section className={styles.page}>
            <Link href="/admin" className={styles.backLink}>← Back to dashboard</Link>
            <div className={styles.heading}>
                <p className={styles.eyebrow}>KIND WORDS, KEPT CLOSE</p>
                <h1>Client stories<span>.</span></h1>
                <p>Add the words and faces behind your favourite moments. Saved reviews appear on the home page.</p>
            </div>
            <TestimonialsManager testimonials={testimonials} publicUrl={publicUrl} />
        </section>
    );
}
