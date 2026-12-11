'use client';

import { useState, type ChangeEvent } from 'react';
import LoadingImage from '@/components/shared/loading-image/LoadingImage';
import type { IntroPhoto } from '@/lib/intro';
import { preparePhotoUpload } from '@/lib/prepare-photo-upload';
import { readAdminApiResponse } from '@/lib/admin-api-response';
import styles from './page.module.scss';

type Props = { photos: IntroPhoto[]; publicUrl: string };

export default function IntroManager({ photos, publicUrl }: Props) {
    const [items, setItems] = useState(photos);
    const [busy, setBusy] = useState(false);
    const [draggedId, setDraggedId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');

    function move(id: string, targetId: string) {
        if (busy || id === targetId) return;
        const from = items.findIndex((photo) => photo.id === id);
        const to = items.findIndex((photo) => photo.id === targetId);
        if (from < 0 || to < 0) return;
        const next = [...items];
        const [photo] = next.splice(from, 1);
        next.splice(to, 0, photo);
        setItems(next);
        setDraggedId(null);
        setStatus('Order changed. Click Save changes to publish it.');
    }

    async function upload(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const files = Array.from(input.files || []);
        if (busy || files.length === 0) return;
        if (items.length + files.length > 12) {
            setError(`You can add ${12 - items.length} more photos. Intro allows up to 12.`);
            input.value = '';
            return;
        }
        setBusy(true);
        setError('');
        let uploaded = 0;
        try {
            for (const file of files) {
                setStatus(`Uploading ${uploaded + 1} of ${files.length}: ${file.name}`);
                const formData = new FormData();
                formData.append('file', await preparePhotoUpload(file));
                const response = await fetch('/api/admin/intro', { method: 'POST', body: formData });
                const data = await readAdminApiResponse<{ photo: IntroPhoto }>(response);
                if (!data.photo?.id) throw new Error('The server did not confirm the photo upload. Refresh the page to check it.');
                setItems((current) => [...current, data.photo]);
                uploaded++;
            }
            setStatus(`${uploaded} photos uploaded and published.`);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to upload photos. Please try again.');
            setStatus(`${uploaded} of ${files.length} photos uploaded.`);
        } finally {
            setBusy(false);
            input.value = '';
        }
    }

    async function remove(id: string) {
        if (busy || !confirm('Delete this photo from Intro?')) return;
        setBusy(true);
        setError('');
        setStatus('Deleting photo…');
        try {
            const response = await fetch(`/api/admin/intro/${id}`, { method: 'DELETE' });
            await readAdminApiResponse(response);
            setItems((current) => current.filter((photo) => photo.id !== id));
            setStatus('Photo deleted.');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to delete photo. Please try again.');
            setStatus('');
        } finally { setBusy(false); }
    }

    async function save() {
        if (busy) return;
        setBusy(true);
        setError('');
        setStatus('Saving…');
        try {
            const response = await fetch('/api/admin/intro', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ photos: items.map((photo) => ({ id: photo.id, alt: photo.alt })) }),
            });
            const data = await readAdminApiResponse<{ photos: { id: string; alt: string }[] }>(response);
            const saved = new Map<string, string>(data.photos.map((photo: { id: string; alt: string }) => [photo.id, photo.alt]));
            setItems((current) => current.map((photo) => ({ ...photo, alt: saved.get(photo.id) ?? photo.alt })));
            setStatus('Changes saved. Alt text and photo order are updated on the home page.');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to save. Please try again.');
            setStatus('');
        } finally { setBusy(false); }
    }

    return (
        <div aria-busy={busy}>
            <div className={styles.toolbar}>
                <span>{items.length} / 12 photos</span>
                <button className={styles.button} type="button" disabled={busy} onClick={save}>
                    Save changes
                </button>
            </div>
            <label className={styles.upload}>
                <span>Upload photos</span>
                <small>WebP, up to 2600 px on the longest edge. Originals are not stored.</small>
                <input type="file" accept="image/*" multiple disabled={busy || items.length >= 12} onChange={upload} />
            </label>
            <p className={styles.description}>Edit alt text or rearrange photos, then click Save changes. Uploads and deletions are published immediately.</p>
            <p role="status" className={styles.status}>{status}</p>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            {items.length === 0 && <p>No photos yet. Upload your first Intro photos.</p>}
            <ol className={styles.grid}>
                {items.map((photo, index) => (
                    <li key={photo.id} className={styles.card} data-dragging={draggedId === photo.id}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => { event.preventDefault(); if (draggedId) move(draggedId, photo.id); }}>
                        <div className={styles.dragHandle} draggable={!busy}
                            onDragStart={(event) => { event.dataTransfer.setData('text/plain', photo.id); event.dataTransfer.effectAllowed = 'move'; setDraggedId(photo.id); }}
                            onDragEnd={() => setDraggedId(null)}>
                            <LoadingImage src={`${publicUrl.replace(/\/$/, '')}/${photo.image_key}`}
                                alt={photo.alt || `Intro photo ${index + 1}`} width={photo.width} height={photo.height}
                                wrapperClassName={styles.frame} className={styles.image} loading="lazy" draggable={false} />
                        </div>
                        <div className={styles.cardTools}>
                            <span>{index + 1}</span>
                            <button type="button" disabled={busy || index === 0} aria-label={`Move photo ${index + 1} earlier`}
                                onClick={() => move(photo.id, items[index - 1].id)}>←</button>
                            <button type="button" disabled={busy || index === items.length - 1} aria-label={`Move photo ${index + 1} later`}
                                onClick={() => move(photo.id, items[index + 1].id)}>→</button>
                            <button type="button" disabled={busy} onClick={() => remove(photo.id)}>Delete</button>
                        </div>
                        <label className={styles.altField}>
                            <span>Alt text</span>
                            <textarea
                                value={photo.alt}
                                onChange={(event) => {
                                    const alt = event.target.value;
                                    setItems((current) => current.map((item) => item.id === photo.id ? { ...item, alt } : item));
                                    setStatus('Alt text changed. Click Save changes to publish it.');
                                }}
                                rows={3}
                                maxLength={1000}
                                disabled={busy}
                                placeholder="Describe what is in this photo"
                            />
                        </label>
                    </li>
                ))}
            </ol>
        </div>
    );
}
