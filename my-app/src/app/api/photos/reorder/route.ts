import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';

export async function PATCH(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    let body;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const photos = body?.photos;
    if (!Array.isArray(photos) || photos.length === 0 || photos.length > 5000 ||
        photos.some((photo) => !photo || typeof photo.id !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(photo.id) ||
            !Number.isSafeInteger(photo.sortOrder) || photo.sortOrder < 0 || photo.sortOrder > 2147483647) ||
        new Set(photos.map((photo) => photo.id)).size !== photos.length ||
        new Set(photos.map((photo) => photo.sortOrder)).size !== photos.length) {
        return NextResponse.json({ error: 'Invalid photo order' }, { status: 400 });
    }

    let client;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        const existing = await client.query(
            'SELECT id, gallery_id FROM photos WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
            [photos.map((photo) => photo.id)],
        );
        if (existing.rows.length !== photos.length || new Set(existing.rows.map((photo) => photo.gallery_id)).size !== 1) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Photos must belong to the same existing gallery' }, { status: 409 });
        }
        for (const photo of photos) {
            await client.query('UPDATE photos SET sort_order = $1 WHERE id = $2', [photo.sortOrder, photo.id]);
        }
        await client.query('COMMIT');
        return NextResponse.json({ success: true });
    } catch (error) {
        if (client) await client.query('ROLLBACK');
        console.error('PATCH /api/photos/reorder error:', error);
        return NextResponse.json({ error: 'Failed to reorder photos' }, { status: 500 });
    } finally {
        client?.release();
    }
}
