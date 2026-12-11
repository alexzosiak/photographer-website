export const GALLERY_SLUG_PATTERN = '[a-z0-9]+(-[a-z0-9]+)*';
export const GALLERY_SLUG_MESSAGE = 'Use lowercase letters, numbers and single hyphens, for example anna-john.';

export function isValidGallerySlug(value: unknown): value is string {
    return typeof value === 'string' && value.length <= 120 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
