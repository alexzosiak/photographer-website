import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { deleteR2Keys, r2 } from '@/lib/r2';
import { pool } from '@/lib/db';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { isValidGallerySlug, GALLERY_SLUG_MESSAGE } from '@/lib/gallery-slug';
import { createPhotoVariants, getPhotoVariantKeys, PHOTO_CACHE_CONTROL } from '@/lib/photo-variants';

export const runtime = 'nodejs';
const MAX_FILE_BYTES = 50 * 1024 * 1024;

export async function POST(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;

    let uploadedKeys: string[] = [];
    try {
        const formData = await request.formData();
        const file = formData.get('file');
        const type = formData.get('type');
        if (!(file instanceof File) || (type !== 'cover' && type !== 'photo')) {
            return NextResponse.json({ error: 'File and valid image type are required' }, { status: 400 });
        }
        if (file.size === 0 || file.size > MAX_FILE_BYTES) {
            return NextResponse.json({ error: 'Image must be between 1 byte and 50 MB' }, { status: 413 });
        }

        let galleryId: string | undefined;
        let slug: string | undefined;
        if (type === 'photo') {
            const id = formData.get('galleryId');
            if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
                return NextResponse.json({ error: 'A valid gallery ID is required' }, { status: 400 });
            }
            const gallery = await pool.query('SELECT id, slug FROM galleries WHERE id = $1', [id]);
            if (gallery.rows.length === 0) {
                return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
            }
            galleryId = id;
            slug = gallery.rows[0].slug;
            if (typeof slug !== 'string' || !slug.trim() || /[/\\]/.test(slug)) {
                return NextResponse.json({ error: 'The gallery slug cannot contain slashes' }, { status: 400 });
            }
        } else {
            const value = formData.get('slug');
            if (!isValidGallerySlug(value)) {
                return NextResponse.json({ error: GALLERY_SLUG_MESSAGE }, { status: 400 });
            }
            slug = value.trim();
        }

        // The source is used only while generating WebP versions; it is never uploaded.
        const buffer = Buffer.from(await file.arrayBuffer());
        const fileId = randomUUID();
        const put = (key: string, body: Buffer) => r2.send(new PutObjectCommand({
            Bucket: process.env.R2_BUCKET_NAME!,
            Key: key,
            Body: body,
            ContentType: 'image/webp',
            CacheControl: PHOTO_CACHE_CONTROL,
        }));

        if (type === 'cover') {
            const cover = await sharp(buffer, { limitInputPixels: 100_000_000 })
                .rotate()
                .resize(1200, 1200, { fit: 'cover', withoutEnlargement: true })
                .webp({ quality: 82 })
                .toBuffer();
            const key = `covers/${slug}/${fileId}.webp`;
            uploadedKeys = [key];
            await put(key, cover);
            return NextResponse.json({ success: true, key });
        }

        const variants = await createPhotoVariants(buffer);
        const { previewKey, displayKey } = getPhotoVariantKeys(slug!, fileId);
        uploadedKeys = [previewKey, displayKey];
        const uploads = await Promise.allSettled([
            put(previewKey, variants.preview),
            put(displayKey, variants.display),
        ]);
        if (uploads.some((upload) => upload.status === 'rejected')) {
            throw new Error('Failed to upload both photo versions');
        }

        // Publish both keys together; a database failure triggers R2 cleanup below.
        const result = await pool.query(`
            INSERT INTO photos (gallery_id, preview_key, display_key, width, height, sort_order)
            VALUES ($1, $2, $3, $4, $5,
                (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM photos WHERE gallery_id = $1))
            RETURNING *
        `, [galleryId, previewKey, displayKey, variants.width, variants.height]);
        return NextResponse.json({ success: true, photo: result.rows[0] }, { status: 201 });
    } catch (error) {
        if (uploadedKeys.length > 0) {
            try {
                await deleteR2Keys(uploadedKeys);
            } catch (cleanupError) {
                console.error('Failed to clean up incomplete photo upload:', cleanupError);
            }
        }
        console.error('POST /api/upload error:', error);
        return NextResponse.json({ error: 'Failed to upload image. Check the file and try again.' }, { status: 500 });
    }
}
