'use client';

import { useEffect, useId, useRef, useState, type TouchEvent } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Testimonial } from '@/lib/testimonials';
import styles from './testimonials.module.scss';

type Props = { testimonials: Testimonial[]; publicUrl: string };

export default function TestimonialsSlider({ testimonials, publicUrl }: Props) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [reducedMotion, setReducedMotion] = useState(false);
    const touchStart = useRef<{ x: number; y: number } | null>(null);
    const id = useId();
    const index = testimonials.length ? activeIndex % testimonials.length : 0;

    useEffect(() => {
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () => setReducedMotion(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        if (
            testimonials.length < 2 || paused || hovered || reducedMotion
        )
            return;
        const interval = window.setInterval(() => {
            if (touchStart.current) return;
            setActiveIndex((current) => (current + 1) % testimonials.length);
        }, 7000);
        return () => window.clearInterval(interval);
    }, [testimonials.length, activeIndex, paused, hovered, reducedMotion]);

    if (testimonials.length === 0) return null;

    const move = (direction: number) => {
        setActiveIndex((current) => (current + direction + testimonials.length) % testimonials.length);
    };

    const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
        const touch = event.touches[0];
        touchStart.current = event.touches.length === 1
            ? { x: touch.clientX, y: touch.clientY }
            : null;
    };

    const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || event.touches.length > 0 || testimonials.length < 2) return;

        const touch = event.changedTouches[0];
        const deltaX = touch.clientX - start.x;
        const deltaY = touch.clientY - start.y;
        if (Math.abs(deltaX) >= 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
            move(deltaX < 0 ? 1 : -1);
        }
    };

    return (
        <section
            className={styles.testimonials}
            aria-labelledby={`${id}-title`}
            aria-roledescription="carousel"
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setHovered(true);
            }}
            onPointerLeave={() => setHovered(false)}
            onFocusCapture={(event) => {
                if (event.target.matches(':focus-visible')) setPaused(true);
            }}
            onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
            }}
        >
            <div className={styles.header}>
                <div>
                    <span className={styles.eyebrow}>Kind words</span>
                    <h2 id={`${id}-title`} className={styles.title}>
                        Testimonials
                    </h2>
                </div>
            </div>
            <div className={styles.slider}>
                {testimonials.length > 1 && (
                    <button
                        type="button"
                        className={`${styles.arrow} ${styles.arrowPrevious}`}
                        onClick={() => move(-1)}
                        aria-label="Previous testimonial"
                        aria-controls={`${id}-panel`}
                    >
                        <ChevronLeft size={20} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                )}
                <div
                    id={`${id}-panel`}
                    className={styles.panel}
                    tabIndex={testimonials.length > 1 ? 0 : undefined}
                    onKeyDown={(event) => {
                        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                            event.preventDefault();
                            move(event.key === 'ArrowLeft' ? -1 : 1);
                        }
                    }}
                    aria-live={paused || reducedMotion ? 'polite' : 'off'}
                    onTouchStart={handleTouchStart}
                    onTouchEnd={handleTouchEnd}
                    onTouchCancel={() => { touchStart.current = null; }}
                >
                {testimonials.map((testimonial, position) => (
                    <div
                        key={testimonial.id}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${position + 1} of ${testimonials.length}`}
                        className={`${styles.card} ${index === position ? styles.cardActive : ''}`}
                        aria-hidden={index !== position}
                        inert={index !== position}
                    >
                        <Image
                            src={`${publicUrl.replace(/\/$/, '')}/${testimonial.image_key}`}
                            alt={testimonial.name}
                            width={testimonial.width}
                            height={testimonial.height}
                            className={styles.image}
                            data-landscape={testimonial.width > testimonial.height || undefined}
                            sizes="(max-width: 767px) calc(100vw - 94px), (max-width: 1023px) 34vw, 320px"
                        />
                        <div className={styles.content}>
                            <span
                                className={styles.quoteMark}
                                aria-hidden="true"
                            >
                                “
                            </span>
                            <blockquote className={styles.quote}>
                                <p>{testimonial.text}</p>
                            </blockquote>
                            <div className={styles.author}>
                                <div>
                                    <p className={styles.name}>
                                        {testimonial.name}
                                    </p>
                                    <p className={styles.occasion}>
                                        {testimonial.location}
                                    </p>
                                </div>
                                <span
                                    className={styles.counter}
                                    aria-label={`Testimonial ${position + 1} of ${testimonials.length}`}
                                >
                                    {String(position + 1).padStart(2, '0')} /{' '}
                                    {String(testimonials.length).padStart(
                                        2,
                                        '0',
                                    )}
                                </span>
                            </div>
                        </div>
                    </div>
                ))}
                </div>
                {testimonials.length > 1 && (
                    <button
                        type="button"
                        className={`${styles.arrow} ${styles.arrowNext}`}
                        onClick={() => move(1)}
                        aria-label="Next testimonial"
                        aria-controls={`${id}-panel`}
                    >
                        <ChevronRight size={20} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                )}
            </div>
        </section>
    );
}
