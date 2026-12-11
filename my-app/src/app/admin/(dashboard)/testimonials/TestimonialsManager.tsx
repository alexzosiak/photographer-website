'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MapPin, Pencil, Plus, Quote, Trash2, X } from 'lucide-react';
import LoadingImage from '@/components/shared/loading-image/LoadingImage';
import type { Testimonial } from '@/lib/testimonials';
import { readAdminApiResponse } from '@/lib/admin-api-response';
import { preparePhotoUpload } from '@/lib/prepare-photo-upload';
import styles from './page.module.scss';

type Props = { testimonials: Testimonial[]; publicUrl: string };

export default function TestimonialsManager({ testimonials, publicUrl }: Props) {
    const [items, setItems] = useState(testimonials);
    const [editing, setEditing] = useState<Testimonial | null>(null);
    const [name, setName] = useState('');
    const [text, setText] = useState('');
    const [location, setLocation] = useState('');
    const [image, setImage] = useState<File | null>(null);
    const [preview, setPreview] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    const formRef = useRef<HTMLFormElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const nameRef = useRef<HTMLInputElement>(null);
    const imageUrl = (key: string) => `${publicUrl.replace(/\/$/, '')}/${key}`;

    useEffect(() => {
        if (!image) { setPreview(''); return; }
        const url = URL.createObjectURL(image);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [image]);

    function reset() {
        setEditing(null);
        setName('');
        setText('');
        setLocation('');
        setImage(null);
        if (fileRef.current) fileRef.current.value = '';
    }

    function edit(testimonial: Testimonial) {
        setEditing(testimonial);
        setName(testimonial.name);
        setText(testimonial.text);
        setLocation(testimonial.location);
        setImage(null);
        if (fileRef.current) fileRef.current.value = '';
        setError('');
        setStatus('');
        formRef.current?.scrollIntoView({ block: 'start' });
        nameRef.current?.focus({ preventScroll: true });
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        setStatus('Saving testimonial…');
        try {
            const form = new FormData();
            form.set('name', name);
            form.set('text', text);
            form.set('location', location);
            if (image) form.set('image', await preparePhotoUpload(image));
            const response = await fetch(editing ? `/api/admin/testimonials/${editing.id}` : '/api/admin/testimonials', {
                method: editing ? 'PATCH' : 'POST', body: form,
            });
            const data = await readAdminApiResponse<{ testimonial: Testimonial }>(response);
            if (!data.testimonial?.id) throw new Error('The server did not return the saved testimonial. Refresh the page to check whether it was saved.');
            setItems((current) => editing
                ? current.map((item) => item.id === editing.id ? data.testimonial : item)
                : [data.testimonial, ...current]);
            reset();
            setStatus('Testimonial saved and published on the home page.');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to connect. Please try again.');
            setStatus('');
        } finally { setBusy(false); }
    }

    async function remove(testimonial: Testimonial) {
        if (busy || !confirm(`Delete the testimonial from ${testimonial.name} and its photo?`)) return;
        setBusy(true);
        setError('');
        setStatus('Deleting testimonial…');
        try {
            const response = await fetch(`/api/admin/testimonials/${testimonial.id}`, { method: 'DELETE' });
            const data = await readAdminApiResponse<{ success: boolean }>(response);
            if (data.success !== true) throw new Error('The server did not confirm deletion. Refresh the page to check the testimonial.');
            setItems((current) => current.filter((item) => item.id !== testimonial.id));
            if (editing?.id === testimonial.id) reset();
            setStatus('Testimonial deleted.');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Unable to connect. Please try again.');
            setStatus('');
        } finally { setBusy(false); }
    }

    const photoPreview = preview || (editing ? imageUrl(editing.image_key) : '');

    return (
        <div aria-busy={busy}>
            <form ref={formRef} onSubmit={save} className={styles.form}>
                <div className={styles.formHeading}>
                    <div><p className={styles.eyebrow}>{editing ? 'MAKE IT JUST RIGHT' : 'A NEW PERSPECTIVE'}</p><h2>{editing ? 'Edit testimonial' : 'Add a testimonial'}</h2></div>
                    {editing && <button className={styles.cancel} type="button" disabled={busy} onClick={() => { reset(); setError(''); setStatus(''); }}><X size={15} aria-hidden="true" /> Cancel editing</button>}
                </div>
                <fieldset disabled={busy} className={styles.fields}>
                    <div className={styles.details}>
                        <div className={styles.row}>
                            <label className={styles.field}><span>Name</span><input ref={nameRef} value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required placeholder="Andrew and Pippa" /></label>
                            <label className={styles.field}><span>Location</span><input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={200} required placeholder="Dublin, Ireland" /></label>
                        </div>
                        <label className={styles.field}><span>Review text</span><textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={10000} rows={7} required placeholder="Their experience, in their own words…" /></label>
                    </div>
                    <div className={styles.photoField}>
                        <span>Photo</span>
                        {photoPreview ? <div className={styles.preview}><img src={photoPreview} alt={name || 'Selected testimonial photo'} /></div> : <div className={styles.placeholder}><Quote size={28} strokeWidth={1} aria-hidden="true" /><span>A face behind the words</span></div>}
                        <input ref={fileRef} type="file" aria-label={editing ? 'Replace testimonial photo' : 'Testimonial photo'} accept="image/*" required={!editing}
                            onChange={(event) => {
                                const file = event.target.files?.[0] || null;
                                if (file && (file.size === 0 || file.size > 50 * 1024 * 1024)) {
                                    setError('Choose a non-empty image up to 50 MB.');
                                    event.target.value = '';
                                    setImage(null);
                                    return;
                                }
                                setError('');
                                setImage(file);
                            }} />
                        {editing && <small>Keep the current photo or choose a replacement.</small>}
                    </div>
                </fieldset>
                <div className={styles.formFooter}><span>All four fields are required.</span><button className={styles.primaryButton} type="submit" disabled={busy}>{!editing && <Plus size={16} aria-hidden="true" />}{busy ? 'Please wait…' : editing ? 'Save changes' : 'Create testimonial'}</button></div>
            </form>
            <p className={styles.status} role="status">{status}</p>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.listHeading}><h2>The kind words collection</h2><span>{items.length} {items.length === 1 ? 'testimonial' : 'testimonials'}</span></div>
            {items.length === 0 && <div className={styles.empty}><Quote size={32} strokeWidth={1} aria-hidden="true" /><h3>Every story has another voice.</h3><p>Add your first client testimonial above.</p></div>}
            <ul className={styles.list}>
                {items.map((testimonial) => (
                    <li key={testimonial.id} className={styles.card}>
                        <LoadingImage src={imageUrl(testimonial.image_key)} alt={testimonial.name} width={testimonial.width} height={testimonial.height}
                            wrapperClassName={styles.cardImage} className={styles.image} loading="lazy" />
                        <div className={styles.cardContent}><Quote size={20} strokeWidth={1} aria-hidden="true" /><blockquote>{testimonial.text}</blockquote><h3>{testimonial.name}</h3><p className={styles.location}><MapPin size={13} aria-hidden="true" />{testimonial.location}</p></div>
                        <div className={styles.cardActions}>
                            <button type="button" disabled={busy} onClick={() => edit(testimonial)} aria-label={`Edit testimonial from ${testimonial.name}`}><Pencil size={14} aria-hidden="true" /> Edit</button>
                            <button className={styles.delete} type="button" disabled={busy} onClick={() => remove(testimonial)} aria-label={`Delete testimonial from ${testimonial.name}`}><Trash2 size={14} aria-hidden="true" /> Delete</button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
