import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { deleteR2Keys, r2 } from '@/lib/r2';
import { PHOTO_CACHE_CONTROL } from '@/lib/photo-variants';

const columns = 'id, name, text, location, image_key, width, height';

export async function saveTestimonial(request: Request, id?: string) {
    let form: FormData;
    try { form = await request.formData(); }
    catch { return NextResponse.json({ error: 'A valid form is required' }, { status: 400 }); }

    const name = form.get('name');
    const text = form.get('text');
    const location = form.get('location');
    if (typeof name !== 'string' || !name.trim() || name.length > 200 ||
        typeof text !== 'string' || !text.trim() || text.length > 10000 ||
        typeof location !== 'string' || !location.trim() || location.length > 200) {
        return NextResponse.json({ error: 'Name and location are required (up to 200 characters); review text is required (up to 10,000 characters).' }, { status: 400 });
    }

    const file = form.get('image');
    if ((!id && !(file instanceof File)) || (file !== null && !(file instanceof File))) {
        return NextResponse.json({ error: 'A photo is required' }, { status: 400 });
    }
    let image;
    if (file instanceof File) {
        if (file.size === 0 || file.size > 50 * 1024 * 1024) {
            return NextResponse.json({ error: 'Image must be between 1 byte and 50 MB' }, { status: 413 });
        }
        try {
            image = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 100_000_000 })
                .rotate()
                .resize(2600, 2600, { fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 85 })
                .toBuffer({ resolveWithObject: true });
        } catch {
            return NextResponse.json({ error: 'Unable to process this photo. Choose a valid image up to 100 megapixels.' }, { status: 400 });
        }
    }

    let client;
    let uploadedKey: string | undefined;
    let committed = false;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        let current;
        if (id) {
            const result = await client.query(`SELECT ${columns} FROM testimonials WHERE id = $1 FOR UPDATE`, [id]);
            current = result.rows[0];
            if (!current) {
                await client.query('ROLLBACK');
                return NextResponse.json({ error: 'Testimonial not found' }, { status: 404 });
            }
        }
        let imageKey = current?.image_key;
        let width = current?.width;
        let height = current?.height;
        if (image) {
            imageKey = `testimonials/${randomUUID()}.webp`;
            width = image.info.width;
            height = image.info.height;
            uploadedKey = imageKey;
            await r2.send(new PutObjectCommand({
                Bucket: process.env.R2_BUCKET_NAME!, Key: imageKey, Body: image.data,
                ContentType: 'image/webp', CacheControl: PHOTO_CACHE_CONTROL,
            }));
        }
        const values = [name.replace(/\s+/gu, ' ').trim(), text.replace(/\r\n?/g, '\n').trim(), location.replace(/\s+/gu, ' ').trim(), imageKey, width, height];
        const result = id
            ? await client.query(`
                UPDATE testimonials SET name = $1, text = $2, location = $3,
                    image_key = $4, width = $5, height = $6, updated_at = NOW()
                WHERE id = $7 RETURNING ${columns}
            `, [...values, id])
            : await client.query(`
                INSERT INTO testimonials (name, text, location, image_key, width, height)
                VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${columns}
            `, values);
        await client.query('COMMIT');
        committed = true;
        if (current && image && current.image_key !== imageKey) {
            try { await deleteR2Keys([current.image_key]); }
            catch (error) { console.error('Failed to remove replaced testimonial photo:', error); }
        }
        return NextResponse.json({ testimonial: result.rows[0] }, { status: id ? 200 : 201 });
    } catch (error) {
        if (client && !committed) {
            try { await client.query('ROLLBACK'); }
            catch (rollbackError) { console.error('Testimonial rollback failed:', rollbackError); }
        }
        if (uploadedKey && !committed) {
            try { await deleteR2Keys([uploadedKey]); }
            catch (cleanupError) { console.error('Failed to clean up testimonial upload:', cleanupError); }
        }
        console.error('Save testimonial error:', error);
        return NextResponse.json({ error: 'Unable to save testimonial. Please try again.' }, { status: 500 });
    } finally { client?.release(); }
}

export async function deleteTestimonial(id: string) {
    let client;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        const result = await client.query('SELECT image_key FROM testimonials WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Testimonial not found' }, { status: 404 });
        }
        await deleteR2Keys([result.rows[0].image_key]);
        await client.query('DELETE FROM testimonials WHERE id = $1', [id]);
        await client.query('COMMIT');
        return NextResponse.json({ success: true });
    } catch (error) {
        if (client) await client.query('ROLLBACK');
        console.error('Delete testimonial error:', error);
        return NextResponse.json({ error: 'Unable to delete testimonial. Please try again.' }, { status: 500 });
    } finally { client?.release(); }
}
