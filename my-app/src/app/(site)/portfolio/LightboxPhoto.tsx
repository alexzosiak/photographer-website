'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import Skeleton from '@/components/shared/skeleton/Skeleton';
import styles from './GalleryLightbox.module.scss';

type Props = {
    src: string;
    alt: string;
    size?: { width: number; height: number };
    direction: number;
    onTransitionChange: (moving: boolean) => void;
};

type ReadyPhoto = {
    src: string;
    alt: string;
    width: number;
    height: number;
};

export default function LightboxPhoto({ src, alt, size, direction, onTransitionChange }: Props) {
    const [slides, setSlides] = useState<{
        current: ReadyPhoto | null;
        previous: ReadyPhoto | null;
        direction: number;
    }>({ current: null, previous: null, direction: 1 });
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const readyPhoto = slides.current;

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
                    const photo = { src, alt, width: image.naturalWidth, height: image.naturalHeight };
                    setSlides((previous) => ({
                        current: photo,
                        previous: previous.current?.src !== src ? previous.current : null,
                        direction,
                    }));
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
    }, [src, alt, direction]);

    useLayoutEffect(() => {
        const track = trackRef.current;
        if (!slides.previous || !track) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setSlides((value) => ({ ...value, previous: null }));
            return;
        }

        onTransitionChange(true);
        // One full slide plus the visible space separating the two frames.
        const offset = 'translateX(calc(-100% - 24px))';
        const animation = track.animate(
            slides.direction > 0
                ? [{ transform: 'translateX(0)' }, { transform: offset }]
                : [{ transform: offset }, { transform: 'translateX(0)' }],
            { duration: 460, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)', fill: 'both' },
        );
        animation.onfinish = () => {
            setSlides((value) => ({ ...value, previous: null }));
        };
        return () => {
            animation.cancel();
            onTransitionChange(false);
        };
    }, [slides.previous, slides.direction, onTransitionChange]);

    const failed = failedSrc === src && readyPhoto?.src !== src;
    const pending = readyPhoto?.src !== src && !failed;
    const visiblePhotos = slides.previous
        ? (slides.direction > 0 ? [slides.previous, readyPhoto] : [readyPhoto, slides.previous])
        : [readyPhoto];

    return (
        <div
            className={styles.lightboxViewport}
            aria-busy={pending}
        >
            <div className={styles.lightboxTrack} ref={trackRef}>
                {visiblePhotos.map((photo) => {
                    const frameSize = photo ?? size ?? { width: 800, height: 600 };
                    const outgoing = photo === slides.previous && photo !== null;
                    return (
                        <div className={styles.lightboxSlide} key={photo?.src ?? 'loading'} aria-hidden={outgoing || undefined}>
                            <div
                                className={styles.lightboxPhoto}
                                style={{
                                    '--photo-width': `${frameSize.width}px`,
                                    '--photo-ratio': frameSize.width / frameSize.height,
                                } as CSSProperties}
                            >
                                {photo ? (
                                    <img
                                        className={styles.lightboxImage}
                                        src={photo.src}
                                        alt={photo.alt}
                                        width={photo.width}
                                        height={photo.height}
                                        draggable={false}
                                    />
                                ) : !failed && <Skeleton className={styles.lightboxPlaceholder} />}
                            </div>
                        </div>
                    );
                })}
            </div>
            {failed && <span className={styles.lightboxError} role="status">Photo unavailable</span>}
        </div>
    );
}
