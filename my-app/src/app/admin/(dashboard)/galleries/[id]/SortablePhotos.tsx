'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LoadingImage from '@/components/shared/loading-image/LoadingImage';
import DeletePhotoButton from './DeletePhotoButton';
import styles from './page.module.scss';

type Photo = {
    id: string;
    key: string;
    preview_key?: string | null;
    sort_order: number;
};

type Props = {
    photos: Photo[];
    title: string;
    publicUrl: string;
};

export default function SortablePhotos({ photos, title, publicUrl }: Props) {
    const router = useRouter();

    const [items, setItems] = useState(photos);
    const [draggedId, setDraggedId] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        setItems(photos);
        setDraggedId(null);
    }, [photos]);

    function handleDragStart(photoId: string) {
        setDraggedId(photoId);
    }

    function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
        event.preventDefault();
    }

    function handleDrop(targetId: string) {
        if (isSaving || !draggedId || draggedId === targetId) return;

        const draggedIndex = items.findIndex((photo) => photo.id === draggedId);
        const targetIndex = items.findIndex((photo) => photo.id === targetId);
        if (draggedIndex < 0 || targetIndex < 0) return;

        const updatedItems = [...items];
        const [draggedItem] = updatedItems.splice(draggedIndex, 1);

        updatedItems.splice(targetIndex, 0, draggedItem);

        setItems(updatedItems);
        setDraggedId(null);
    }

    async function saveOrder() {
        if (isSaving) return;
        setIsSaving(true);

        try {
            const res = await fetch('/api/photos/reorder', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    photos: items.map((photo, index) => ({
                        id: photo.id,
                        sortOrder: index + 1,
                    })),
                }),
            });

            if (!res.ok) {
                alert('Failed to save order');
                return;
            }
            router.refresh();
        } catch {
            alert('Failed to save order');
        } finally {
            setIsSaving(false);
        }
    }

    if (items.length === 0) {
        return <p className={styles.emptyPhotos}>No photos yet. Upload photos to this gallery to see them here.</p>;
    }

    return (
        <div>
            <div className={styles.photoTools}>
                <p>Drag photos to rearrange them, then save the order.</p>
                <button className={styles.saveButton} type="button" onClick={saveOrder} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save order'}
                </button>
            </div>

            <div className={styles.photoGrid}>
                {items.map((photo, index) => (
                    <div
                        key={photo.id}
                        className={styles.photoCard}
                        data-dragging={draggedId === photo.id}
                        draggable={!isSaving}
                        onDragStart={() => handleDragStart(photo.id)}
                        onDragEnd={() => setDraggedId(null)}
                        onDragOver={handleDragOver}
                        onDrop={() => handleDrop(photo.id)}
                    >
                        <DeletePhotoButton photoId={photo.id} />

                        <LoadingImage
                            wrapperClassName={styles.photoFrame}
                            className={styles.photo}
                            src={`${publicUrl.replace(/\/$/, '')}/${(photo.preview_key || photo.key).replace(/^\//, '')}`}
                            alt={`${title} — photo ${index + 1}`}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                        />
                        <span className={styles.photoNumber}>{index + 1}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
