'use client';

import Link from 'next/link';
import { useState, type DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { GalleryListItem } from '@/lib/galleries';
import { readAdminApiResponse } from '@/lib/admin-api-response';
import styles from './page.module.scss';

export default function SortableGalleries({ galleries }: { galleries: GalleryListItem[] }) {
    const router = useRouter();
    const [items, setItems] = useState(galleries);
    const [saved, setSaved] = useState(galleries);
    const [draggedId, setDraggedId] = useState<string | null>(null);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const dirty = items.some((item, index) => item.id !== saved[index]?.id);

    function move(id: string, targetIndex: number) {
        if (saving || targetIndex < 0 || targetIndex >= items.length) return;
        const from = items.findIndex(item => item.id === id);
        if (from < 0 || from === targetIndex) return;
        const next = [...items];
        const [item] = next.splice(from, 1);
        next.splice(targetIndex, 0, item);
        setItems(next);
        setError('');
    }

    function drop(event: DragEvent<HTMLLIElement>, id: string) {
        event.preventDefault();
        if (draggedId) move(draggedId, items.findIndex(item => item.id === id));
        setDraggedId(null);
    }

    async function save() {
        if (saving || !dirty) return;
        setSaving(true);
        setError('');
        try {
            const response = await fetch('/api/admin/galleries/reorder', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids: items.map(item => item.id), previousIds: saved.map(item => item.id) }),
            });
            await readAdminApiResponse(response);
            setSaved(items);
            router.refresh();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to save gallery order. Please try again.');
        } finally { setSaving(false); }
    }

    return <>
        {(dirty || error) && <div className={styles.orderToolbar}>
            <p role="status">{error || 'You have changed the gallery order. Save to publish it.'}</p>
            <div>
                <button type="button" className={styles.cancelOrder} disabled={saving}
                    onClick={() => { setItems(saved); setError(''); }}>Cancel</button>
                <button type="button" className={styles.button} disabled={saving || !dirty} onClick={save}>
                    {saving ? 'Saving…' : 'Save order'}
                </button>
            </div>
        </div>}
        <div className={styles.collectionLabel}><span>THE COLLECTION</span><span>{items.length} galleries</span></div>
        {items.length === 0 && <div className={styles.empty}><h2>A new story is waiting.</h2><p>Create your first gallery to start building your collection.</p></div>}
        <ul className={styles.list} aria-label="Galleries. Drag to reorder, or focus a card and use Alt and the up or down arrow keys.">
            {items.map((gallery, index) => <li
                key={gallery.id}
                className={styles.item}
                draggable={!saving && items.length > 1}
                tabIndex={items.length > 1 ? 0 : undefined}
                data-gallery-id={gallery.id}
                data-dragging={draggedId === gallery.id}
                data-reorder-active={activeId === gallery.id}
                aria-label={`${gallery.title}, position ${index + 1} of ${items.length}`}
                onDragStart={event => {
                    if ((event.target as Element).closest('button, a')) { event.preventDefault(); return; }
                    setDraggedId(gallery.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', gallery.id);
                }}
                onDragEnd={() => setDraggedId(null)}
                onDragOver={event => { if (draggedId && !saving) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }}
                onDrop={event => drop(event, gallery.id)}
                onKeyDown={event => {
                    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                        event.preventDefault();
                        move(gallery.id, index + (event.key === 'ArrowUp' ? -1 : 1));
                    }
                }}
            >
                <div className={styles.preview} onClick={() => setActiveId(activeId === gallery.id ? null : gallery.id)}>
                    {gallery.coverUrl ? <img className={styles.cover} src={gallery.coverUrl} alt={gallery.title}
                        width={420} height={520} loading="lazy" draggable={false} /> : <div className={styles.noCover}>No cover</div>}
                </div>
                {items.length > 1 && <div className={styles.reorderControls}>
                    <button type="button" disabled={saving || index === 0} aria-label={`Move ${gallery.title} earlier`}
                        onClick={() => move(gallery.id, index - 1)}><ArrowUp size={16} aria-hidden="true" /></button>
                    <button type="button" disabled={saving || index === items.length - 1} aria-label={`Move ${gallery.title} later`}
                        onClick={() => move(gallery.id, index + 1)}><ArrowDown size={16} aria-hidden="true" /></button>
                </div>}
                <div className={styles.itemContent}>
                    <div>
                        <span className={styles.label}>Album</span>
                        <strong className={styles.itemTitle}>{gallery.title}</strong>
                        <p className={styles.slug}>/{gallery.slug}</p>
                    </div>
                    <Link href={`/admin/galleries/${gallery.id}`} className={styles.editLink} draggable={false}>Edit gallery ↗</Link>
                </div>
            </li>)}
        </ul>
    </>;
}
