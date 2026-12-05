import type { Metadata } from 'next';
import Hero from '@/components/home-page/Hero/Hero';
import heroImage from '@/components/home-page/Hero/hero.png';
import Intro from '@/components/home-page/Intro/Intro';
import About from '@/components/home-page/about/About';
import ForYou from '@/components/home-page/for-you/Foryou';
import ContactCta from '@/components/home-page/contact-cta/Contact-cta';
import Testimonials from '@/components/home-page/testimonials/Testimonials';
import SectionDivider from '@/components/shared/devider/Devider';
import styles from './home.module.scss';

export const dynamic = 'force-dynamic';

const title = 'Wedding Photographer in Ireland | Viktoria Mokina';
const description = 'Natural, emotional wedding and family photography by Viktoria Mokina in Dublin, Wexford and across Ireland. Explore the portfolio and enquire about your date.';
// Set SITE_URL to the public origin (e.g. https://your-domain.ie) once known.
const siteUrl = process.env.SITE_URL;
const socialImages = siteUrl ? [{
    url: heroImage.src,
    width: heroImage.width,
    height: heroImage.height,
    alt: 'Wedding photography by Viktoria Mokina in Ireland',
}] : undefined;

export const metadata: Metadata = {
    title,
    description,
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    alternates: siteUrl ? { canonical: '/' } : undefined,
    openGraph: {
        type: 'website',
        locale: 'en_IE',
        siteName: 'Viktoria Mokina Photography',
        title,
        description,
        url: siteUrl ? '/' : undefined,
        images: socialImages,
    },
    twitter: {
        card: siteUrl ? 'summary_large_image' : 'summary',
        title,
        description,
        images: socialImages,
    },
};


export default function Home() {
    return (
        <>
            <Hero />
            <Intro />
            <SectionDivider className={styles.divider}/>
            <About/>
            <SectionDivider className={styles.divider}/>
            <ForYou/>
            <SectionDivider className={styles.divider}/>
            <Testimonials/>
            <SectionDivider className={styles.divider}/>
            <ContactCta/>
        </>
    );
}

