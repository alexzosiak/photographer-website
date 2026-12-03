'use client';

import Link from 'next/link';
import LoadingImage from '@/components/shared/loading-image/LoadingImage';
import styles from './page.module.scss';


type Gallery = {
    id: string;
    title: string;
    slug: string;
    coverUrl: string | null;
};

type Props = {
    galleries: Gallery[];
};

export default function GalleryClient({ galleries }: Props) {
    return (
        <>
            {galleries.length > 0 ? (
                <div className={styles.grid}>
                    {galleries.map((gallery) => (
                        <Link
                            key={gallery.id}
                            href={`/portfolio/${gallery.slug}`}
                            className={styles.card}
                        >
                            <div className={styles.imageFrame}>
                                {gallery.coverUrl ? (
                                    <LoadingImage
                                        className={styles.cover}
                                        src={gallery.coverUrl}
                                        alt={gallery.title}
                                        width={720}
                                        height={900}
                                    />
                                ) : (
                                    <div className={styles.noCover}>No cover</div>
                                )}
                            </div>

                            <span className={styles.cardMeta}>
                                Photo story
                            </span>
                            <h2 className={styles.cardTitle}>
                                {gallery.title}
                            </h2>
                        </Link>
                    ))}
                </div>
            ) : (
                <div className={styles.empty}>
                    <p>No galleries yet.</p>
                </div>
            )}
        </>
    );
}
