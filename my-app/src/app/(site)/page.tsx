import type { Metadata, ResolvingMetadata } from 'next';
import Hero from '@/components/home-page/Hero/Hero';
import Intro from '@/components/home-page/Intro/Intro';
import About from '@/components/home-page/about/About';
import ForYou from '@/components/home-page/for-you/Foryou';
import ContactCta from '@/components/home-page/contact-cta/Contact-cta';
import Testimonials from '@/components/home-page/testimonials/Testimonials';
import SectionDivider from '@/components/shared/devider/Devider';
import styles from './home.module.scss';

export const dynamic = 'force-dynamic';

const title = 'Wedding Photographer in Ireland | Viktoria Mokina';
const description =
    'Sincere, documentary wedding photography across Dublin, Wexford, Wicklow, Waterford, Kilkenny, Kildare & Meath. Viktoria Mokina captures real, unscripted moments.';

// Set SITE_URL to the public origin (e.g. https://your-domain.ie) once known.
const siteUrl = process.env.SITE_URL;

export async function generateMetadata(
    _props: unknown,
    parent: ResolvingMetadata,
): Promise<Metadata> {
    const inherited = await parent;

    return {
        title: { absolute: title },
        description,
        alternates: siteUrl ? { canonical: '/' } : undefined,
        openGraph: {
            ...inherited.openGraph,
            title,
            description,
            url: siteUrl ? '/' : undefined,
        },
        twitter: {
            ...inherited.twitter,
            title,
            description,
        },
    };
}

export default function Home() {
    return (
        <>
            <Hero />
            <Intro />
            <SectionDivider className={styles.divider} />
            <About />
            <SectionDivider className={styles.divider} />
            <ForYou />
            <SectionDivider className={styles.divider} />
            <Testimonials />
            <SectionDivider className={styles.divider} />
            <ContactCta />
        </>
    );
}
