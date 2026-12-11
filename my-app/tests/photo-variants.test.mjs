import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { load } = require('./helpers/load-ts.cjs');
const { createPhotoVariants, getPhotoVariantKeys } = load('src/lib/photo-variants.ts');

async function image(width, height, orientation) {
    let pipeline = sharp({ create: { width, height, channels: 3, background: '#738f9c' } }).jpeg();
    if (orientation) pipeline = pipeline.withMetadata({ orientation });
    return pipeline.toBuffer();
}

test('4000x6000 photo becomes proportional preview and display versions', async () => {
    const source = await image(4000, 6000);
    const original = Buffer.from(source);
    const variants = await createPhotoVariants(source);
    const preview = await sharp(variants.preview).metadata();
    const display = await sharp(variants.display).metadata();
    assert.deepEqual([preview.width, preview.height, preview.format], [533, 800, 'webp']);
    assert.deepEqual([display.width, display.height, display.format], [1733, 2600, 'webp']);
    assert.deepEqual([variants.width, variants.height], [1733, 2600]);
    assert.deepEqual(source, original, 'original bytes must stay unchanged');
});

test('landscape photos preserve their proportions', async () => {
    const variants = await createPhotoVariants(await image(3000, 2000));
    const preview = await sharp(variants.preview).metadata();
    assert.deepEqual([preview.width, preview.height], [800, 533]);
    assert.deepEqual([variants.width, variants.height], [2600, 1733]);
});

test('EXIF rotation is applied before computing dimensions', async () => {
    const variants = await createPhotoVariants(await image(1200, 800, 6));
    const preview = await sharp(variants.preview).metadata();
    assert.deepEqual([preview.width, preview.height], [533, 800]);
    assert.deepEqual([variants.width, variants.height], [800, 1200]);
    assert.equal(preview.orientation, undefined);
});

test('small photos are never enlarged', async () => {
    const variants = await createPhotoVariants(await image(320, 200));
    const preview = await sharp(variants.preview).metadata();
    assert.deepEqual([preview.width, preview.height], [320, 200]);
    assert.deepEqual([variants.width, variants.height], [320, 200]);
});

test('invalid input fails instead of producing broken web versions', async () => {
    await assert.rejects(() => createPhotoVariants(Buffer.from('not an image')));
});

test('a photo has exactly two WebP keys in its gallery folder', () => {
    assert.deepEqual(getPhotoVariantKeys('wedding-story', 'photo-id'), {
        previewKey: 'galleries/wedding-story/preview/photo-id.webp',
        displayKey: 'galleries/wedding-story/display/photo-id.webp',
    });
});
