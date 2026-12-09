import Link from 'next/link';
import type { Metadata, ResolvingMetadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import GalleryLightbox from '../GalleryLightbox';
import { getGalleryBySlug } from '@/lib/galleries';
import styles from './page.module.scss';

export const dynamic = 'force-dynamic';

const getGallery = cache(getGalleryBySlug);

type GalleryPageProps = {
    params: Promise<{ slug: string }>;
};

export async function generateMetadata(
    { params }: GalleryPageProps,
    parent: ResolvingMetadata,
): Promise<Metadata> {
    const { slug } = await params;
    const data = await getGallery(slug);

    if (!data) notFound();

    const inherited = await parent;
    const { gallery } = data;
    const publicUrl = process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
    const coverUrl = gallery.cover_key && publicUrl
        ? `${publicUrl.replace(/\/$/, '')}/${gallery.cover_key.replace(/^\//, '')}`
        : undefined;
    const images = coverUrl ? [{ url: coverUrl, alt: gallery.title }] : undefined;
    const description = `${gallery.title} — photography by Viktoria Mokina in Ireland. Explore the full gallery.`;
    const canonical = process.env.SITE_URL
        ? `/portfolio/${encodeURIComponent(gallery.slug)}`
        : undefined;

    return {
        title: gallery.title,
        description,
        alternates: canonical ? { canonical } : undefined,
        openGraph: {
            ...inherited.openGraph,
            title: `${gallery.title} | Viktoria Mokina`,
            description,
            url: canonical,
            images: images ?? inherited.openGraph?.images,
        },
        twitter: {
            ...inherited.twitter,
            card: images ? 'summary_large_image' : inherited.twitter?.card,
            title: `${gallery.title} | Viktoria Mokina`,
            description,
            images: images ?? inherited.twitter?.images,
        },
    };
}

export default async function SingleGalleryPage({ params }: GalleryPageProps) {
    const { slug } = await params;
    const data = await getGallery(slug);

    if (!data) {
        notFound();
    }

    const { gallery, photos } = data;

    return (
        <section className={styles.page} aria-labelledby="gallery-title">
            <Link href="/portfolio" className={styles.backLink}>
                Back to all galleries
            </Link>

            <div className={styles.header}>
                <h1 id="gallery-title" className={styles.title}>
                    {gallery.title}
                </h1>
                <p className={styles.count}>
                    {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
                </p>
            </div>

            {photos.length > 0 ? (
                <GalleryLightbox
                    photos={photos}
                    title={gallery.title}
                    publicUrl={
                        process.env.R2_PUBLIC_URL ||
                        process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
                        ''
                    }
                />
            ) : (
                <p className={styles.empty}>
                    Photos from this story are coming soon.
                </p>
            )}
        </section>
    );
}
