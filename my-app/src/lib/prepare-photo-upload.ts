// Leave space for multipart fields below Vercel's default 4.5 MB request limit.
const MAX_UPLOAD_BYTES = 4_000_000;
const MAX_SOURCE_BYTES = 50 * 1024 * 1024;

export async function preparePhotoUpload(file: File): Promise<File> {
    if (!file.size || file.size > MAX_SOURCE_BYTES) {
        throw new Error(`${file.name}: Choose a non-empty image up to 50 MB.`);
    }
    if (file.size <= MAX_UPLOAD_BYTES) return file;

    const url = URL.createObjectURL(file);
    const image = new Image();
    const canvas = document.createElement('canvas');
    try {
        await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error(`${file.name}: Unable to read this photo. Export it as JPEG, PNG or WebP and try again.`));
            image.src = url;
        });
        const { naturalWidth: width, naturalHeight: height } = image;
        if (!width || !height || width * height > 100_000_000) {
            throw new Error(`${file.name}: Choose an image up to 100 megapixels.`);
        }
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser cannot prepare this photo. Try a smaller JPEG or WebP.');

        // The website already stores display photos with a longest edge of 2600 px.
        // Browsers apply EXIF orientation when decoding the image for the canvas.
        let scale = Math.min(1, 2600 / Math.max(width, height));
        for (let attempt = 0; attempt < 4; attempt++) {
            canvas.width = Math.max(1, Math.round(width * scale));
            canvas.height = Math.max(1, Math.round(height * scale));
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            for (const quality of [0.92, 0.85, 0.78]) {
                const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
                if (!blob) throw new Error(`${file.name}: Unable to prepare the photo. Try exporting a smaller JPEG or WebP.`);
                if (blob.size <= MAX_UPLOAD_BYTES) {
                    // Some browsers fall back to PNG if WebP encoding is unavailable.
                    const extension = blob.type === 'image/webp' ? 'webp' : 'png';
                    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type: blob.type });
                }
            }
            scale *= 0.8;
        }
        throw new Error(`${file.name}: This photo is still too large. Export a smaller JPEG or WebP and try again.`);
    } finally {
        URL.revokeObjectURL(url);
        image.onload = null;
        image.onerror = null;
        image.src = '';
        canvas.width = 0;
        canvas.height = 0;
    }
}
