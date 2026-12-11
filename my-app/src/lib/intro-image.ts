import { processImage } from '@/lib/image-processing';

export async function createIntroImage(source: Buffer) {
    return processImage(source, { width: 2600, height: 2600, fit: 'inside', quality: 85 });
}
