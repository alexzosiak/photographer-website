'use client';

import { useState } from 'react';
import LoadingImage from '@/components/shared/loading-image/LoadingImage';
import DeletePhotoButton from './DeletePhotoButton';
import PhotoAltForm from './PhotoAltForm';
import styles from './page.module.scss';

export type Photo = {
    id: string;
    alt: string;
    preview_key: string;
    sort_order: number;
};

type Props = {
    photos: Photo[];
    title: string;
    publicUrl: string;
    isSaving: boolean;
    onChange: (photos: Photo[]) => void;
};

export default function SortablePhotos({ photos: items, title, publicUrl, isSaving, onChange }: Props) {
    const [draggedId, setDraggedId] = useState<string | null>(null);

    function handleDragStart(photoId: string) {
        setDraggedId(photoId);
    }

    function handleAltChange(photoId: string, alt: string) {
        onChange(items.map((photo) => photo.id === photoId ? { ...photo, alt } : photo));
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

        onChange(updatedItems);
        setDraggedId(null);
    }

    if (items.length === 0) {
        return <p className={styles.emptyPhotos}>No photos yet. Upload photos to this gallery to see them here.</p>;
    }

    return (
        <div>
            <div className={styles.photoTools}>
                <p>Edit alt text or drag photos to rearrange them, then click Save changes above.</p>
            </div>

            <div className={styles.photoGrid}>
                {items.map((photo, index) => (
                    <div
                        key={photo.id}
                        className={styles.photoCard}
                        data-dragging={draggedId === photo.id}
                        onDragOver={handleDragOver}
                        onDrop={() => handleDrop(photo.id)}
                    >
                        <DeletePhotoButton photoId={photo.id} />

                        <div
                            className={styles.photoDragHandle}
                            draggable={!isSaving}
                            onDragStart={() => handleDragStart(photo.id)}
                            onDragEnd={() => setDraggedId(null)}
                        >
                            <LoadingImage
                                wrapperClassName={styles.photoFrame}
                                className={styles.photo}
                                src={`${publicUrl.replace(/\/$/, '')}/${photo.preview_key.replace(/^\//, '')}`}
                                alt={photo.alt || `${title} — photo ${index + 1}`}
                                loading="lazy"
                                decoding="async"
                                draggable={false}
                            />
                        </div>
                        <span className={styles.photoNumber}>{index + 1}</span>
                        <PhotoAltForm
                            alt={photo.alt || ''}
                            fallbackAlt={`${title} — photo ${index + 1}`}
                            disabled={isSaving}
                            onChange={(alt) => handleAltChange(photo.id, alt)}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
}
