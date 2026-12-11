'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { GALLERY_SLUG_PATTERN, GALLERY_SLUG_MESSAGE } from '@/lib/gallery-slug';
import { preparePhotoUpload } from '@/lib/prepare-photo-upload';
import { readAdminApiResponse } from '@/lib/admin-api-response';
import styles from './page.module.scss';

export default function NewGalleryPage() {
    const router = useRouter();

    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState('');
    const [coverKey, setCoverKey] = useState('');
    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isSaving) return;
        setIsSaving(true);
        try {
            const currentSlug = slug.trim();
            let nextCoverKey = coverKey;
            if (coverFile && !nextCoverKey) {
                if (!currentSlug) throw new Error('Enter a slug before creating the gallery');
                const formData = new FormData();
                formData.append('file', await preparePhotoUpload(coverFile));
                formData.append('slug', currentSlug);
                formData.append('type', 'cover');
                const uploadRes = await fetch('/api/upload', { method: 'POST', body: formData });
                const uploadData = await readAdminApiResponse<{ key: string }>(uploadRes);
                nextCoverKey = uploadData.key;
                setCoverKey(uploadData.key);
            }

            const res = await fetch('/api/galleries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, slug: currentSlug, coverKey: nextCoverKey }),
            });
            await readAdminApiResponse(res);
            router.push('/admin/galleries');
            router.refresh();
        } catch (error) {
            alert(error instanceof Error ? error.message : 'Unable to create the gallery. Please try again.');
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <section className={styles.page}>
            <Link href="/admin/galleries" className={styles.backLink}>
                ← Back to galleries
            </Link>
            <h1 className={styles.title}>Create Gallery</h1>

            <form onSubmit={handleSubmit} className={styles.form}>
                <label className={styles.field}>
                    <span>Title</span>
                    <input
                        className={styles.input}
                        disabled={isSaving}
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder="Family Session"
                    />
                </label>

                <label className={styles.field}>
                    <span>Slug</span>
                    <input
                        className={styles.input}
                        disabled={isSaving}
                        value={slug}
                        required
                        maxLength={120}
                        pattern={GALLERY_SLUG_PATTERN}
                        title={GALLERY_SLUG_MESSAGE}
                        onChange={(event) => setSlug(event.target.value)}
                        placeholder="family-session"
                    />
                </label>

                <div className={styles.coverUpload}>
                    <h2>Cover</h2>
                    <p>
                        Choose a cover image. It will upload when you create the
                        gallery.
                    </p>
                    <input
                        className={styles.fileInput}
                        type="file"
                        disabled={isSaving}
                        accept="image/*"
                        onChange={(event) => {
                            setCoverFile(event.target.files?.[0] || null);
                            setCoverKey('');
                        }}
                    />
                </div>

                {coverKey && (
                    <p>
                        Cover uploaded: <strong>{coverKey}</strong>
                    </p>
                )}

                <button type="submit" className={styles.button} disabled={isSaving}>
                    {isSaving ? 'Creating…' : 'Create'}
                </button>
            </form>
        </section>
    );
}
