import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { deleteR2Keys } from '@/lib/r2';
import { getGalleryById } from '@/lib/galleries';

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
        const { title, slug, coverKey } = await request.json();
        if (typeof title !== 'string' || !title.trim() || typeof slug !== 'string' || !slug.trim()) {
            return NextResponse.json({ error: 'Title and slug are required' }, { status: 400 });
        }
        const nextCoverKey = coverKey || null;
        client = await pool.connect();
        await client.query('BEGIN');
        const current = await client.query('SELECT cover_key FROM galleries WHERE id = $1 FOR UPDATE', [id]);
        if (current.rows.length === 0) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
        }
        const previousCoverKey = current.rows[0].cover_key;
        const result = await client.query(`
            UPDATE galleries SET title = $1, slug = $2, cover_key = $3, updated_at = NOW()
            WHERE id = $4 RETURNING *
        `, [title.trim(), slug.trim(), nextCoverKey, id]);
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
