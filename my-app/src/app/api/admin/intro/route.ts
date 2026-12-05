import { randomUUID } from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';
import { authorizeAdminRequest } from '@/lib/adminAuth';
import { pool } from '@/lib/db';
import { createIntroImage } from '@/lib/intro-image';
import { PHOTO_CACHE_CONTROL } from '@/lib/photo-variants';
import { deleteR2Keys, r2 } from '@/lib/r2';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;

    let client;
    let uploadedKey: string | undefined;
    try {
        const formData = await request.formData();
        const file = formData.get('file');
        if (!(file instanceof File)) {
            return NextResponse.json({ error: 'An image file is required' }, { status: 400 });
        }
        if (file.size === 0 || file.size > 50 * 1024 * 1024) {
            return NextResponse.json({ error: 'Image must be between 1 byte and 50 MB' }, { status: 413 });
        }
        let image;
        try {
            image = await createIntroImage(Buffer.from(await file.arrayBuffer()));
        } catch {
            return NextResponse.json({ error: 'Unable to process this image. Choose a valid image up to 100 megapixels.' }, { status: 400 });
        }

        client = await pool.connect();
        await client.query('BEGIN');
        // All intro mutations share this transaction lock, including concurrent uploads.
        await client.query("SELECT pg_advisory_xact_lock(810012)");
        const slot = await client.query(`
            SELECT position FROM generate_series(1, 12) AS slots(position)
            WHERE NOT EXISTS (SELECT 1 FROM intro WHERE sort_order = position)
            ORDER BY position LIMIT 1
        `);
        if (slot.rows.length === 0) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Intro can contain up to 12 photos. Delete a photo before adding another.' }, { status: 409 });
        }

        const id = randomUUID();
        const key = `intro/${id}.webp`;
        uploadedKey = key;
        await r2.send(new PutObjectCommand({
            Bucket: process.env.R2_BUCKET_NAME!, Key: key, Body: image.data,
            ContentType: 'image/webp', CacheControl: PHOTO_CACHE_CONTROL,
        }));
        const result = await client.query(`
            INSERT INTO intro (id, image_key, width, height, sort_order)
            VALUES ($1, $2, $3, $4, $5) RETURNING id, alt, image_key, width, height, sort_order
        `, [id, key, image.width, image.height, slot.rows[0].position]);
        await client.query('COMMIT');
        uploadedKey = undefined;
        return NextResponse.json({ photo: result.rows[0] }, { status: 201 });
    } catch (error) {
        if (client) await client.query('ROLLBACK');
        if (uploadedKey) {
            try { await deleteR2Keys([uploadedKey]); }
            catch (cleanupError) { console.error('Failed to clean up intro upload:', cleanupError); }
        }
        console.error('POST intro error:', error);
        return NextResponse.json({ error: 'Failed to upload photo. Please try again.' }, { status: 500 });
    } finally {
        client?.release();
    }
}

export async function PATCH(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;

    const body = await request.json().catch(() => null);
    const photos = body?.photos;
    if (photos !== undefined && (!Array.isArray(photos) || photos.some((photo) =>
        !photo || typeof photo.alt !== 'string' || photo.alt.length > 1000))) {
        return NextResponse.json({ error: 'Alt text must be a string of up to 1000 characters' }, { status: 400 });
    }
    const ids = photos !== undefined ? photos.map((photo: { id: string }) => photo.id) : body?.ids;
    if (!Array.isArray(ids) || ids.length > 12 || new Set(ids).size !== ids.length ||
        ids.some((id) => typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))) {
        return NextResponse.json({ error: 'A complete list of unique photo IDs is required' }, { status: 400 });
    }

    let client;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(810012)');
        const current = await client.query('SELECT id FROM intro');
        if (current.rows.length !== ids.length || current.rows.some((photo) => !ids.includes(photo.id))) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Photos have changed. Refresh the page and try again.' }, { status: 409 });
        }
        await client.query(`
            UPDATE intro AS photo SET sort_order = changes.position::integer
            FROM unnest($1::uuid[]) WITH ORDINALITY AS changes(id, position)
            WHERE photo.id = changes.id
        `, [ids]);
        let savedPhotos;
        if (photos !== undefined) {
            const changes = photos.map((photo: { id: string; alt: string }) => ({
                id: photo.id,
                alt: photo.alt.replace(/\s+/gu, ' ').trim(),
            }));
            const updated = await client.query(`
                UPDATE intro AS photo SET alt = changes.alt
                FROM jsonb_to_recordset($1::jsonb) AS changes(id uuid, alt text)
                WHERE photo.id = changes.id
                RETURNING photo.id, photo.alt
            `, [JSON.stringify(changes)]);
            savedPhotos = updated.rows;
        }
        await client.query('COMMIT');
        return NextResponse.json({ success: true, photos: savedPhotos });
    } catch (error) {
        if (client) await client.query('ROLLBACK');
        console.error('PATCH intro error:', error);
        return NextResponse.json({ error: 'Failed to save photo changes' }, { status: 500 });
    } finally {
        client?.release();
    }
}
