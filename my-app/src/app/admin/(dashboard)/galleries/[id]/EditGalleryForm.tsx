'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from './page.module.scss';
import type { Photo } from './SortablePhotos';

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

                formData.append('file', coverFile);
                formData.append('slug', currentSlug);
                formData.append('type', 'cover');

                const uploadRes = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData,
                });

                const uploadData = await uploadRes.json();

                if (!uploadRes.ok) {
                    alert('Cover upload failed');
                    return;
                }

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

            if (!res.ok) {
                alert('Failed to update gallery');
                return;
            }

            router.refresh();
        } catch {
            alert('Unable to connect. Please try again.');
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

                {coverKey && (
                    <img
                        className={styles.coverPreview}
                        src={`${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/${coverKey}`}
                        alt={title}
                        width={160}
                        height={200}
                    />
                )}

                <input
                    className={styles.fileInput}
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                        setCoverFile(event.target.files?.[0] || null);
                    }}
                />
            </div>
        </form>
    );
}
