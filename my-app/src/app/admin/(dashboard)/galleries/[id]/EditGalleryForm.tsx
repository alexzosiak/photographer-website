'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import styles from './page.module.scss';
import type { Photo } from './SortablePhotos';
import { GALLERY_SLUG_PATTERN, GALLERY_SLUG_MESSAGE } from '@/lib/gallery-slug';
import { preparePhotoUpload } from '@/lib/prepare-photo-upload';
import { readAdminApiResponse } from '@/lib/admin-api-response';

type Gallery = {
    id: string;
    title: string;
    slug: string;
    cover_key: string | null;
};

type Props = {
    gallery: Gallery;
    photos: Photo[];
    isSaving: boolean;
    onSavingChange: (saving: boolean) => void;
};

export default function EditGalleryForm({ gallery, photos, isSaving, onSavingChange: setIsSaving }: Props) {
    const router = useRouter();

    const [title, setTitle] = useState(gallery.title);
    const [slug, setSlug] = useState(gallery.slug);
    const [coverKey, setCoverKey] = useState(gallery.cover_key || '');
    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [savedCoverKey, setSavedCoverKey] = useState(gallery.cover_key || '');
    const [coverFilePreview, setCoverFilePreview] = useState('');
    const coverInput = useRef<HTMLInputElement>(null);
    const coverPreview = coverFilePreview || (coverKey ? `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/${coverKey}` : '');

    useEffect(() => {
        if (!coverFile) { setCoverFilePreview(''); return; }
        const url = URL.createObjectURL(coverFile);
        setCoverFilePreview(url);
        return () => URL.revokeObjectURL(url);
    }, [coverFile]);

    function clearCoverFile() {
        setCoverFile(null);
        setCoverFilePreview('');
        if (coverInput.current) coverInput.current.value = '';
    }

    const [isPhotoUploading, setIsPhotoUploading] = useState(false);

    useEffect(() => {
        function handlePhotoUpload(event: Event) {
            const uploadEvent = event as CustomEvent<{ isUploading: boolean }>;

            setIsPhotoUploading(uploadEvent.detail.isUploading);
        }

        window.addEventListener('gallery-photo-upload', handlePhotoUpload);

        return () => {
            window.removeEventListener(
                'gallery-photo-upload',
                handlePhotoUpload,
            );
        };
    }, []);


    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (isSaving || isPhotoUploading) return;
        setIsSaving(true);

        try {
            let nextCoverKey = coverKey;

            if (coverFile) {
                const currentSlug = slug.trim();

                if (!currentSlug) {
                    alert('Enter a slug before saving the gallery');
                    return;
                }

                const formData = new FormData();

                formData.append('file', await preparePhotoUpload(coverFile));
                formData.append('slug', currentSlug.toLowerCase());
                formData.append('type', 'cover');

                const uploadRes = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData,
                });

                const uploadData = await readAdminApiResponse<{ key: string }>(uploadRes);

                nextCoverKey = uploadData.key;
                setCoverKey(uploadData.key);
            }

            const res = await fetch(`/api/admin/galleries/${gallery.id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    title,
                    slug,
                    coverKey: nextCoverKey,
                    photos: photos.map((photo, index) => ({ id: photo.id, alt: photo.alt, sortOrder: index + 1 })),
                }),
            });

            await readAdminApiResponse(res);

            setSavedCoverKey(nextCoverKey);
            clearCoverFile();

            router.refresh();
        } catch (error) {
            alert(error instanceof Error ? error.message : 'Unable to connect. Please try again.');
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} className={styles.settingsForm}>
            <div className={styles.formHeader}>
                <div>
                    <span className={styles.label}>Settings</span>
                    <h3>Gallery settings</h3>
                </div>
                <button
                    type="submit"
                    className={styles.saveButton}
                    disabled={isSaving || isPhotoUploading}
                >
                    {isSaving
                        ? 'Saving...'
                        : isPhotoUploading
                          ? 'Uploading photos...'
                          : 'Save changes'}
                </button>
            </div>

            <div className={styles.formGrid}>
                <label className={styles.field}>
                    <span>Title</span>
                    <input
                        className={styles.input}
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                    />
                </label>

                <label className={styles.field}>
                    <span>Slug</span>
                    <input
                        className={styles.input}
                        value={slug}
                        required
                        maxLength={120}
                        pattern={slug === gallery.slug ? undefined : GALLERY_SLUG_PATTERN}
                        title={GALLERY_SLUG_MESSAGE}
                        onChange={(event) => setSlug(event.target.value)}
                    />
                </label>
            </div>

            <div className={styles.coverField}>
                <div>
                    <span className={styles.label}>Cover</span>
                    <p>
                        Upload a vertical cover image for the public gallery
                        card.
                    </p>
                </div>

                {coverPreview ? (
                    <img
                        className={styles.coverPreview}
                        src={coverPreview}
                        alt={title}
                        width={160}
                        height={240}
                    />
                ) : <div className={styles.coverPlaceholder}>No cover</div>}

                <div className={styles.coverControls}>
                    <input
                        ref={coverInput}
                        aria-label="Choose cover image"
                        className={styles.fileInput}
                        type="file"
                        accept="image/*"
                        disabled={isSaving || isPhotoUploading}
                        onChange={(event) => {
                            setCoverFile(event.target.files?.[0] || null);
                        }}
                    />
                    {(coverKey || coverFile) && <button
                        type="button"
                        className={styles.dangerButton}
                        disabled={isSaving || isPhotoUploading}
                        onClick={() => { setCoverKey(''); clearCoverFile(); }}
                    >Remove cover</button>}
                    {!coverKey && !coverFile && savedCoverKey && <>
                        <p role="status">The cover will be removed when you save changes.</p>
                        <button type="button" className={styles.undoCover} disabled={isSaving || isPhotoUploading}
                            onClick={() => setCoverKey(savedCoverKey)}>Undo removal</button>
                    </>}
                </div>
            </div>
        </form>
    );
}
