'use client';

import { useId } from 'react';
import styles from './page.module.scss';

type Props = {
    alt: string;
    fallbackAlt: string;
    disabled: boolean;
    onChange: (alt: string) => void;
};

export default function PhotoAltForm({ alt, fallbackAlt, disabled, onChange }: Props) {
    const inputId = useId();

    return (
        <div className={styles.photoAltForm}>
            <label htmlFor={inputId}>Alt text</label>
            <textarea
                id={inputId}
                className={styles.photoAltInput}
                value={alt}
                onChange={(event) => onChange(event.target.value)}
                rows={3}
                maxLength={1000}
                disabled={disabled}
                placeholder={fallbackAlt}
            />
        </div>
    );
}
