'use client';

import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import styles from './result-modal.module.scss';

type ResultModalProps = {
    status: 'success' | 'error';
    errorMessage?: string;
    onClose: () => void;
};

const AUTO_CLOSE_MS = 7000;

export default function ResultModal({ status, errorMessage, onClose }: ResultModalProps) {
    const id = useId();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const isSuccess = status === 'success';

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const timer = window.setTimeout(onClose, AUTO_CLOSE_MS);

        return () => {
            window.clearTimeout(timer);
            dialog.close();
            document.body.style.overflow = previousOverflow;
        };
    }, [status, onClose]);

    return (
        <dialog
            ref={dialogRef}
            className={styles.dialog}
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-description`}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className={`${styles.notice} ${isSuccess ? styles.success : styles.error}`}>
                <button
                    type="button"
                    className={styles.close}
                    aria-label="Close notification"
                    onClick={onClose}
                    autoFocus
                >
                    <X size={20} aria-hidden="true" />
                </button>
                <span className={styles.icon}>
                    {isSuccess
                        ? <CircleCheck size={30} strokeWidth={1.25} aria-hidden="true" />
                        : <CircleAlert size={30} strokeWidth={1.25} aria-hidden="true" />}
                </span>
                <p className={styles.eyebrow}>{isSuccess ? 'Message sent' : 'Delivery unsuccessful'}</p>
                <h2 id={`${id}-title`} className={styles.title}>
                    {isSuccess ? 'Thank you for reaching out.' : 'Let’s try that again.'}
                </h2>
                <div id={`${id}-description`} className={styles.description}>
                    {isSuccess
                        ? <p>Thank you for getting in touch. I will get back to you within 24 hours.</p>
                        : <>
                            <p>{errorMessage || 'Your message could not be sent. Please try again.'}</p>
                            <p>Your details have been kept so you can try again.</p>
                        </>}
                </div>
                <p className={styles.hint}>This message closes automatically after {AUTO_CLOSE_MS / 1000} seconds.</p>
            </div>
        </dialog>
    );
}
