import { createRequire } from 'node:module';
import { Pool } from 'pg';
import { S3Client, CopyObjectCommand, DeleteObjectsCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getPhotoVariantKeys } from '../src/lib/photo-variants.ts';

const require = createRequire(import.meta.url);
require('@next/env').loadEnvConfig(process.cwd());
const apply = process.argv.includes('--apply');
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    query_timeout: 30000,
});
const r2 = new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY, secretAccessKey: process.env.R2_SECRET_KEY },
});
const Bucket = process.env.R2_BUCKET_NAME;

try {
    const { rows } = await pool.query(`
        SELECT p.id, p.preview_key, p.display_key, g.slug
        FROM photos p JOIN galleries g ON g.id = p.gallery_id ORDER BY p.id
    `);
    const pending = rows.filter((photo) => !(
        photo.preview_key.startsWith(`galleries/${photo.slug}/preview/`) &&
        photo.display_key.startsWith(`galleries/${photo.slug}/display/`) &&
        photo.preview_key.split('/').pop() === photo.display_key.split('/').pop()
    ));
    console.log(`${pending.length} photos need slug-based R2 folders. Mode: ${apply ? 'apply' : 'read-only'}.`);
    if (apply) {
        for (const photo of pending) {
            try {
                if (!photo.slug.trim() || /[/\\]/.test(photo.slug)) throw new Error('Invalid gallery slug');
                const { previewKey, displayKey } = getPhotoVariantKeys(photo.slug, photo.id);
                const pairs = [[photo.preview_key, previewKey], [photo.display_key, displayKey]];
                // Copy and verify BOTH objects before changing any URL in the database.
                // On an error leave copies intact: a lost DB response could hide a successful update.
                for (const [source, target] of pairs) {
                    const before = await r2.send(new HeadObjectCommand({ Bucket, Key: source }));
                    await r2.send(new CopyObjectCommand({
                        Bucket,
                        Key: target,
                        CopySource: `${Bucket}/${source.split('/').map(encodeURIComponent).join('/')}`,
                        MetadataDirective: 'COPY',
                    }));
                    const after = await r2.send(new HeadObjectCommand({ Bucket, Key: target }));
                    if (before.ContentLength !== after.ContentLength || before.ETag !== after.ETag) {
                        throw new Error('Copied image verification failed');
                    }
                }
                const updated = await pool.query(`
                    UPDATE photos p SET preview_key = $1, display_key = $2
                    FROM galleries g
                    WHERE p.id = $3 AND p.preview_key = $4 AND p.display_key = $5
                        AND g.id = p.gallery_id AND g.slug = $6
                    RETURNING p.id
                `, [previewKey, displayKey, photo.id, photo.preview_key, photo.display_key, photo.slug]);
                if (updated.rowCount !== 1) throw new Error('Photo or gallery changed during move; retry');

                const oldKeys = pairs.filter(([source, target]) => source !== target).map(([source]) => source);
                if (oldKeys.length) {
                    const deleted = await r2.send(new DeleteObjectsCommand({
                        Bucket, Delete: { Objects: oldKeys.map((Key) => ({ Key })) },
                    }));
                    if (deleted.Errors?.length) throw new Error('New URLs saved, but old copies could not be removed');
                }
                console.log(`Moved photo ${photo.id} to galleries/${photo.slug}/preview/ and display/.`);
            } catch (error) {
                console.error(`Photo ${photo.id}: ${error.message}`);
                process.exitCode = 1;
            }
        }
    }
} catch (error) {
    console.error('Photo storage organization failed:', error.code || error.name);
    process.exitCode = 1;
} finally {
    await pool.end();
    r2.destroy();
}
