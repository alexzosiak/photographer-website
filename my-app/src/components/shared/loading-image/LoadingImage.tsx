'use client';

import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';
import Skeleton from '../skeleton/Skeleton';
import styles from './loading-image.module.scss';

type Props = ImgHTMLAttributes<HTMLImageElement> & {
    src: string;
    alt: string;
    wrapperClassName?: string;
    cropLandscape?: boolean;
};

function ImageWithState({ wrapperClassName = '', className = '', onLoad, onError, alt, cropLandscape = false, style, ...props }: Props) {
    const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
    const [landscape, setLandscape] = useState(false);
    const imageRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        const image = imageRef.current;
        if (image?.complete) {
            setStatus(image.naturalWidth > 0 ? 'loaded' : 'error');
            if (cropLandscape) setLandscape(image.naturalWidth > image.naturalHeight);
        }
    }, [cropLandscape]);

    return (
        <div className={`${styles.frame} ${wrapperClassName}`} data-state={status} aria-busy={status === 'loading'}>
            {status === 'loading' && <Skeleton className={styles.placeholder} />}
            <img
                {...props}
                ref={imageRef}
                alt={alt}
                className={`${styles.image} ${className}`}
                style={{ ...style, ...(cropLandscape && landscape ? { objectFit: 'cover' } : {}) }}
                onLoad={(event) => {
                    if (cropLandscape) setLandscape(event.currentTarget.naturalWidth > event.currentTarget.naturalHeight);
                    setStatus('loaded');
                    onLoad?.(event);
                }}
                onError={(event) => {
                    setStatus('error');
                    onError?.(event);
                }}
            />
            {status === 'error' && (
                <span className={styles.error} role="status">Photo unavailable</span>
            )}
        </div>
    );
}

export default function LoadingImage(props: Props) {
    // A new source gets its own loading state, including when navigating the lightbox.
    return <ImageWithState key={props.src} {...props} />;
}
