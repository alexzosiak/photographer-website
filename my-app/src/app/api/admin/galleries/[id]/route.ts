import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { deleteR2Keys } from '@/lib/r2';
import { getGalleryById } from '@/lib/galleries';
import { isValidGallerySlug, GALLERY_SLUG_MESSAGE } from '@/lib/gallery-slug';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    try {
        const { id } = await params;
        const data = await getGalleryById(id);
        if (!data) return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
        return NextResponse.json(data);
    } catch (error) {
        console.error('GET admin gallery error:', error);
        return NextResponse.json({ error: 'Failed to load gallery' }, { status: 500 });
    }
}

export async function PATCH(request: Request, { params }: Context) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    let client;
    try {
        const { id } = await params;
        const { title, slug, coverKey, photos } = await request.json();
        if (typeof title !== 'string' || !title.trim() || typeof slug !== 'string' || !slug.trim()) {
            return NextResponse.json({ error: 'Title and slug are required' }, { status: 400 });
        }
        const validSlug = Boolean(isValidGallerySlug(slug));
        // Existing mixed-case addresses can be preserved, but never assigned anew.
        if (!validSlug && !isValidGallerySlug(slug.toLowerCase())) {
            return NextResponse.json({ error: GALLERY_SLUG_MESSAGE }, { status: 400 });
        }
        if (photos !== undefined && (!Array.isArray(photos) || photos.some((photo) =>
            !photo || typeof photo.id !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(photo.id) ||
            typeof photo.alt !== 'string' || photo.alt.length > 1000 ||
            !Number.isSafeInteger(photo.sortOrder) || photo.sortOrder < 1,
        ) || new Set(photos.map((photo) => photo.id)).size !== photos.length)) {
            return NextResponse.json({ error: 'Invalid photo changes' }, { status: 400 });
        }
        const nextCoverKey = coverKey || null;
        client = await pool.connect();
        await client.query('BEGIN');
        const current = await client.query('SELECT cover_key, slug FROM galleries WHERE id = $1 FOR UPDATE', [id]);
        if (current.rows.length === 0) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
        }
        if (!validSlug && slug !== current.rows[0].slug) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: GALLERY_SLUG_MESSAGE }, { status: 400 });
        }
        const previousCoverKey = current.rows[0].cover_key;
        const result = await client.query(`
            UPDATE galleries SET title = $1, slug = $2, cover_key = $3, updated_at = NOW()
            WHERE id = $4 RETURNING *
        `, [title.trim(), slug.trim(), nextCoverKey, id]);
        if (photos !== undefined) {
            const updated = await client.query(`
                UPDATE photos AS photo
                SET alt = changes.alt, sort_order = changes."sortOrder"
                FROM jsonb_to_recordset($1::jsonb) AS changes(id uuid, alt text, "sortOrder" integer)
                WHERE photo.id = changes.id AND photo.gallery_id = $2
                RETURNING photo.id
            `, [JSON.stringify(photos.map((photo: { id: string; alt: string; sortOrder: number }) =>
                ({ ...photo, alt: photo.alt.replace(/\s+/gu, ' ').trim() }))), id]);
            if (updated.rowCount !== photos.length) {
                await client.query('ROLLBACK');
                return NextResponse.json({ error: 'Some photos no longer belong to this gallery. Refresh and try again.' }, { status: 409 });
            }
        }
        await client.query('COMMIT');
        if (previousCoverKey && previousCoverKey !== nextCoverKey) {
            try {
                await deleteR2Keys([previousCoverKey]);
            } catch (error) {
                console.error('Failed to delete previous gallery cover:', error);
            }
        }
        return NextResponse.json({ gallery: result.rows[0] });
    } catch (error) {
        if (client) await client.query('ROLLBACK');
        console.error('PATCH admin gallery error:', error);
        return NextResponse.json({ error: 'Failed to update gallery' }, { status: 500 });
    } finally {
        client?.release();
    }
}

export async function DELETE(request: Request, { params }: Context) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    try {
        const { id } = await params;
        const data = await getGalleryById(id);
        if (!data) return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
        await deleteR2Keys([
            ...(data.gallery.cover_key ? [data.gallery.cover_key] : []),
            ...data.photos.flatMap((photo) => [photo.preview_key, photo.display_key]),
        ]);
        await pool.query('DELETE FROM galleries WHERE id = $1', [id]);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('DELETE gallery error:', error);
        return NextResponse.json({ error: 'Failed to delete gallery' }, { status: 500 });
    }
}
