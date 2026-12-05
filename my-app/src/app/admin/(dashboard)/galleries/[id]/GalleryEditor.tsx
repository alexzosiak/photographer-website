'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import EditGalleryForm from './EditGalleryForm';
import SortablePhotos, { type Photo } from './SortablePhotos';

type Props = {
    gallery: { id: string; title: string; slug: string; cover_key: string | null };
    photos: Photo[];
    publicUrl: string;
    children: ReactNode;
};

export default function GalleryEditor({ gallery, photos, publicUrl, children }: Props) {
    const [items, setItems] = useState(photos);
    const [isSaving, setIsSaving] = useState(false);

    const previousPhotos = useRef(photos);
    useEffect(() => {
        const previous = previousPhotos.current;
        previousPhotos.current = photos;
        setItems((current) => {
            const previousById = new Map(previous.map((photo) => [photo.id, photo]));
            const incomingById = new Map(photos.map((photo) => [photo.id, photo]));
            const reordered = current.some((photo, index) => photo.id !== previous[index]?.id);
            const ordered = reordered
                ? [...current.filter((photo) => incomingById.has(photo.id)),
                    ...photos.filter((photo) => !current.some((item) => item.id === photo.id))]
                : photos;
            const drafts = new Map(current.map((photo) => [photo.id, photo]));
            return ordered.map((photo) => {
                const incoming = incomingById.get(photo.id)!;
                const draft = drafts.get(photo.id);
                return draft && draft.alt !== previousById.get(photo.id)?.alt
                    ? { ...incoming, alt: draft.alt }
                    : incoming;
            });
        });
    }, [photos]);

    return (
        <>
            <EditGalleryForm gallery={gallery} photos={items} isSaving={isSaving} onSavingChange={setIsSaving} />
            {children}
            <SortablePhotos photos={items} title={gallery.title} publicUrl={publicUrl} isSaving={isSaving} onChange={setItems} />
        </>
    );
}
