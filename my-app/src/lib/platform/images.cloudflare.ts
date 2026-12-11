import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { ImageOptions, ProcessedImage } from '@/lib/platform/image-types';

type ImageInfo = { width?: number; height?: number; format?: string };
type ImagesBinding = {
    info(stream: ReadableStream<Uint8Array>): Promise<ImageInfo>;
    input(stream: ReadableStream<Uint8Array>): {
        transform(options: Record<string, unknown>): {
            output(options: { format: string; quality: number; anim: boolean }): Promise<{ response(): Response }>;
        };
    };
};

export async function processImage(source: Buffer, options: ImageOptions): Promise<ProcessedImage> {
    const { env } = getCloudflareContext();
    const images = (env as unknown as { IMAGES?: ImagesBinding }).IMAGES;
    if (!images) throw new Error('Cloudflare Images binding IMAGES is required');
    // Admin uploads are prepared below 4 MB in the browser; this also guards direct calls.
    if (!source.length || source.length > 20 * 1024 * 1024) throw new Error('Choose an image up to 20 MB');
    const stream = (bytes: Uint8Array) => new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(bytes); controller.close(); },
    });
    const original = await images.info(stream(source));
    if (!original.width || !original.height || original.width * original.height > 100_000_000 ||
        !['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'jpeg', 'png', 'webp', 'avif', 'gif'].includes(original.format || '')) {
        throw new Error('Choose a valid raster image up to 100 megapixels');
    }
    const result = await images.input(stream(source)).transform({
        width: options.width,
        height: options.height,
        fit: options.fit === 'inside' ? 'scale-down' : 'crop',
    }).output({ format: 'image/webp', quality: options.quality, anim: false });
    const response = result.response();
    if (!response.ok) throw new Error('Cloudflare could not process this photo');
    const data = Buffer.from(await response.arrayBuffer());
    // Read final dimensions so EXIF orientation is represented consistently in SQL.
    const processed = await images.info(stream(data));
    if (!processed.width || !processed.height || processed.width > options.width || processed.height > options.height) {
        throw new Error('Unexpected image dimensions');
    }
    return { data, width: processed.width, height: processed.height };
}
