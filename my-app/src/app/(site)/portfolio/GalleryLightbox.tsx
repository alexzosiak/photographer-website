"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { GalleryPhoto } from '@/lib/galleries';
import LoadingImage from '@/components/shared/loading-image/LoadingImage';
import LightboxPhoto from './LightboxPhoto';
import styles from './GalleryLightbox.module.scss';
import { getJustifiedLayout } from './justified-layout';

type Props = {
    photos: Pick<GalleryPhoto, 'id' | 'key' | 'preview_key' | 'display_key' | 'width' | 'height'>[];
    title: string;
    publicUrl: string;
};

export default function GalleryLightbox({ photos, title, publicUrl }: Props) {
    const [activeIndex, setActiveIndex] = useState<number | null>(null);
    const [slideDirection, setSlideDirection] = useState(1);
    const isTransitioning = useRef(false);
    const handleTransitionChange = useCallback((moving: boolean) => {
        isTransitioning.current = moving;
    }, []);
    const [containerWidth, setContainerWidth] = useState(0);
    const [imageSizes, setImageSizes] = useState<Record<string, { width: number; height: number }>>({});
    const gridRef = useRef<HTMLUListElement>(null);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const swipeStart = useRef<{ x: number; y: number } | null>(null);
    const suppressClickUntil = useRef(0);
    const isOpen = activeIndex !== null;
    const activePhoto = activeIndex !== null ? photos[activeIndex] : null;
    const activeSize = activePhoto && (activePhoto.width && activePhoto.height
        ? { width: activePhoto.width, height: activePhoto.height }
        : imageSizes[activePhoto.key]);
    const imageUrl = (key: string) => `${publicUrl.replace(/\/$/, '')}/${key}`;

    useEffect(() => {
        if (activeIndex === null || photos.length < 2) return;
        const neighbours = new Set([
            (activeIndex - 1 + photos.length) % photos.length,
            (activeIndex + 1) % photos.length,
        ]);
        const images = [...neighbours].map((index) => {
            const photo = photos[index];
            const image = new window.Image();
            image.decoding = 'async';
            image.fetchPriority = 'low';
            image.src = `${publicUrl.replace(/\/$/, '')}/${photo.display_key || photo.key}`;
            return image;
        });
        return () => {
            // Release the preload elements while keeping the browser's image cache.
            images.length = 0;
        };
    }, [activeIndex, photos, publicUrl]);

    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (!grid) return;

        setContainerWidth(grid.getBoundingClientRect().width);
        const observer = new ResizeObserver(([entry]) => {
            setContainerWidth(entry.contentRect.width);
        });
        observer.observe(grid);

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        // Cached images can finish loading before React attaches the load handler.
        const loadedSizes: Record<string, { width: number; height: number }> = {};
        gridRef.current?.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
            const key = image.dataset.photoKey;
            if (key && !photos.some((photo) => photo.key === key && photo.width && photo.height) && image.complete && image.naturalWidth && image.naturalHeight) {
                loadedSizes[key] = { width: image.naturalWidth, height: image.naturalHeight };
            }
        });
        if (Object.keys(loadedSizes).length > 0) {
            setImageSizes((sizes) => ({ ...sizes, ...loadedSizes }));
        }
    }, [photos]);

    const layout = useMemo(() => getJustifiedLayout(
        photos.map((photo) => {
            const size = photo.width && photo.height ? { width: photo.width, height: photo.height } : imageSizes[photo.key];
            return size ? size.width / size.height : 1.5;
        }),
        containerWidth,
        {
            gap: containerWidth <= 540 ? 8 : 16,
            targetHeight: containerWidth <= 540 ? 200 : containerWidth <= 900 ? 240 : 300,
            maxRowItems: containerWidth <= 540 ? 2 : 6,
        },
    ), [photos, imageSizes, containerWidth]);

    useEffect(() => {
        if (!isOpen) return;
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        return () => {
            dialog.close();
            document.body.style.overflow = previousOverflow;
        };
    }, [isOpen]);

    const close = () => setActiveIndex(null);
    const move = (direction: number) => {
        if (isTransitioning.current) return;
        setSlideDirection(direction);
        setActiveIndex((index) => index === null ? null : (index + direction + photos.length) % photos.length);
    };

    return (
        <>
            <ul
                ref={gridRef}
                className={styles.galleryGrid}
                data-ready={containerWidth > 0}
                style={containerWidth > 0 ? { height: layout.height } : undefined}
            >
                {photos.map((photo, index) => (
                    <li
                        key={photo.id}
                        className={styles.galleryItem}
                        style={layout.positions[index]}
                    >
                        <button
                            type="button"
                            className={styles.galleryPhotoButton}
                            onClick={() => setActiveIndex(index)}
                            aria-label={`Open photo ${index + 1} of ${photos.length}: ${title}`}
                            aria-haspopup="dialog"
                        >
                            <LoadingImage
                                src={imageUrl(photo.preview_key || photo.key)}
                                data-photo-key={photo.key}
                                alt={`${title} — photo ${index + 1}`}
                                loading="lazy"
                                decoding="async"
                                width={photo.width || imageSizes[photo.key]?.width}
                                height={photo.height || imageSizes[photo.key]?.height}
                                onLoad={(event) => {
                                    if (photo.width && photo.height) return;
                                    const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
                                    if (!width || !height) return;
                                    setImageSizes((sizes) => {
                                        const previous = sizes[photo.key];
                                        return previous?.width === width && previous.height === height
                                            ? sizes
                                            : { ...sizes, [photo.key]: { width, height } };
                                    });
                                }}
                            />
                        </button>
                    </li>
                ))}
            </ul>

            <dialog
                ref={dialogRef}
                className={styles.lightbox}
                aria-label={`${title} — photo viewer`}
                onTouchStart={(event) => {
                    swipeStart.current = null;
                    if (event.touches.length !== 1 ||
                        (event.target instanceof Element && event.target.closest('button'))) return;
                    const touch = event.touches[0];
                    swipeStart.current = { x: touch.clientX, y: touch.clientY };
                }}
                onTouchMove={(event) => {
                    if (event.touches.length !== 1) {
                        swipeStart.current = null;
                        suppressClickUntil.current = Date.now() + 500;
                    }
                }}
                onTouchEnd={(event) => {
                    const start = swipeStart.current;
                    swipeStart.current = null;
                    if (!start || event.touches.length > 0) return;
                    const touch = event.changedTouches[0];
                    if (!touch) return;
                    const dx = touch.clientX - start.x;
                    const dy = touch.clientY - start.y;
                    // A drag must not become a backdrop click that closes the viewer.
                    if (Math.hypot(dx, dy) > 10) suppressClickUntil.current = Date.now() + 500;
                    if (photos.length > 1 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                        move(dx < 0 ? 1 : -1);
                    }
                }}
                onTouchCancel={() => { swipeStart.current = null; }}
                onClickCapture={(event) => {
                    if (Date.now() < suppressClickUntil.current) {
                        event.preventDefault();
                        event.stopPropagation();
                    }
                }}
                onCancel={(event) => {
                    event.preventDefault();
                    close();
                }}
                onClick={(event) => {
                    if (event.target === event.currentTarget || (event.target instanceof HTMLElement &&
                        (event.target.classList.contains(styles.lightboxSlide) ||
                         event.target.classList.contains(styles.lightboxViewport)))) close();
                }}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                        event.preventDefault();
                        move(event.key === 'ArrowRight' ? 1 : -1);
                    }
                }}
            >
                {activePhoto && (
                    <>
                        <button type="button" className={styles.lightboxClose} onClick={close} aria-label="Close photo">
                            <X size={26} aria-hidden="true" />
                        </button>
                        {photos.length > 1 && (
                            <button type="button" className={styles.lightboxPrev} onClick={() => move(-1)} aria-label="Previous photo">
                                <ChevronLeft size={32} aria-hidden="true" />
                            </button>
                        )}
                        <LightboxPhoto
                            src={imageUrl(activePhoto.display_key || activePhoto.key)}
                            alt={`${title} — photo ${activeIndex! + 1}`}
                            size={activeSize || undefined}
                            direction={slideDirection}
                            onTransitionChange={handleTransitionChange}
                        />
                        {photos.length > 1 && (
                            <button type="button" className={styles.lightboxNext} onClick={() => move(1)} aria-label="Next photo">
                                <ChevronRight size={32} aria-hidden="true" />
                            </button>
                        )}
                    </>
                )}
            </dialog>
        </>
    );
}
