'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Skeleton from '@/components/shared/skeleton/Skeleton';
import styles from './GalleryLightbox.module.scss';

type Props = {
    src: string;
    alt: string;
    size?: { width: number; height: number };
};

type ReadyPhoto = {
    src: string;
    alt: string;
    width: number;
    height: number;
};

export default function LightboxPhoto({ src, alt, size }: Props) {
    const [readyPhoto, setReadyPhoto] = useState<ReadyPhoto | null>(null);
    const [failedSrc, setFailedSrc] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const image = new window.Image();
        image.decoding = 'async';
        image.fetchPriority = 'high';
        image.onload = async () => {
            try {
                // Keep the previous frame until the replacement can be painted.
                await image.decode();
                if (!cancelled) {
                    setReadyPhoto({ src, alt, width: image.naturalWidth, height: image.naturalHeight });
                }
            } catch {
                if (!cancelled) setFailedSrc(src);
            }
        };
        image.onerror = () => {
            if (!cancelled) setFailedSrc(src);
        };
        image.src = src;

        return () => {
            cancelled = true;
            image.onload = null;
            image.onerror = null;
        };
    }, [src, alt]);

    const frameSize = readyPhoto ?? size ?? { width: 800, height: 600 };
    const failed = failedSrc === src && readyPhoto?.src !== src;
    const pending = readyPhoto?.src !== src && !failed;

    return (
        <div
            className={styles.lightboxPhoto}
            style={{
                '--photo-width': `${frameSize.width}px`,
                '--photo-ratio': frameSize.width / frameSize.height,
            } as CSSProperties}
            aria-busy={pending}
        >
            {readyPhoto ? (
                <img
                    className={styles.lightboxImage}
                    src={readyPhoto.src}
                    alt={readyPhoto.alt}
                    width={readyPhoto.width}
                    height={readyPhoto.height}
                    draggable={false}
                />
            ) : !failed && <Skeleton className={styles.lightboxPlaceholder} />}
            {failed && <span className={styles.lightboxError} role="status">Photo unavailable</span>}
        </div>
    );
}
