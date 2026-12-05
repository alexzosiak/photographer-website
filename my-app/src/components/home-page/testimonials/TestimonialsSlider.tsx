'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import type { Testimonial } from '@/lib/testimonials';
import styles from './testimonials.module.scss';

type Props = { testimonials: Testimonial[]; publicUrl: string };

export default function TestimonialsSlider({ testimonials, publicUrl }: Props) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [interacting, setInteracting] = useState(false);
    const id = useId();
    const index = testimonials.length ? activeIndex % testimonials.length : 0;

    useEffect(() => {
        if (testimonials.length < 2 || paused || interacting || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const interval = window.setInterval(() => {
            setActiveIndex((current) => (current + 1) % testimonials.length);
        }, 5000);
        return () => window.clearInterval(interval);
    }, [testimonials.length, paused, interacting]);

    if (testimonials.length === 0) return null;
    function move(direction: number) {
        setActiveIndex((current) => (current + direction + testimonials.length) % testimonials.length);
    }

    return (
        <section className={styles.testimonials} aria-labelledby={`${id}-title`} aria-roledescription="carousel"
            onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
            onFocusCapture={() => setInteracting(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}>
            <div className={styles.header}>
                <div><span className={styles.eyebrow}>Kind words</span><h2 id={`${id}-title`} className={styles.title}>Testimonials</h2></div>
                {testimonials.length > 1 && <div className={styles.controls}>
                    <button type="button" className={styles.arrow} onClick={() => move(-1)} aria-label="Previous testimonial" aria-controls={`${id}-panel`}><ArrowLeft size={22} strokeWidth={1.25} aria-hidden="true" /></button>
                    <button type="button" className={styles.arrow} onClick={() => setPaused(!paused)} aria-label={paused ? 'Play testimonials' : 'Pause testimonials'} aria-pressed={paused}>{paused ? <Play size={17} strokeWidth={1.25} aria-hidden="true" /> : <Pause size={17} strokeWidth={1.25} aria-hidden="true" />}</button>
                    <button type="button" className={styles.arrow} onClick={() => move(1)} aria-label="Next testimonial" aria-controls={`${id}-panel`}><ArrowRight size={22} strokeWidth={1.25} aria-hidden="true" /></button>
                </div>}
            </div>
            <div id={`${id}-panel`} className={styles.panel} aria-live={paused || interacting ? 'polite' : 'off'}>
                {testimonials.map((testimonial, position) => (
                    <div key={testimonial.id} role="group" aria-roledescription="slide" aria-label={`${position + 1} of ${testimonials.length}`}
                        className={`${styles.card} ${index === position ? styles.cardActive : ''}`}
                        aria-hidden={index !== position} inert={index !== position}>
                        <Image src={`${publicUrl.replace(/\/$/, '')}/${testimonial.image_key}`} alt={testimonial.name}
                            width={testimonial.width} height={testimonial.height} unoptimized className={styles.image}
                            sizes="(max-width: 402px) calc(100vw - 82px), (max-width: 767px) 320px, (max-width: 1023px) 34vw, 320px" />
                        <div className={styles.content}>
                            <span className={styles.quoteMark} aria-hidden="true">“</span>
                            <blockquote className={styles.quote}><p>{testimonial.text}</p></blockquote>
                            <div className={styles.author}>
                                <div><p className={styles.name}>{testimonial.name}</p><p className={styles.occasion}>{testimonial.location}</p></div>
                                <span className={styles.counter} aria-label={`Testimonial ${position + 1} of ${testimonials.length}`}>{String(position + 1).padStart(2, '0')} / {String(testimonials.length).padStart(2, '0')}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
