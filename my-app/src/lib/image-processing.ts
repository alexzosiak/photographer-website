import sharp from 'sharp';
import type { ImageOptions, ProcessedImage } from '@/lib/platform/image-types';

// This module is replaced at build time for Cloudflare. It never ships to Workers.
export async function processImage(source: Buffer, options: ImageOptions): Promise<ProcessedImage> {
    const image = await sharp(source, { limitInputPixels: 100_000_000 })
        .rotate()
        .resize(options.width, options.height, { fit: options.fit, withoutEnlargement: true })
        .webp({ quality: options.quality })
        .toBuffer({ resolveWithObject: true });
    return { data: image.data, width: image.info.width, height: image.info.height };
}
