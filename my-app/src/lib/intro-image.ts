import sharp from 'sharp';

export async function createIntroImage(source: Buffer) {
    const image = await sharp(source, { limitInputPixels: 100_000_000 })
        .rotate()
        .resize(2600, 2600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer({ resolveWithObject: true });
    return { data: image.data, width: image.info.width, height: image.info.height };
}
