export type ImageOptions = {
    width: number;
    height: number;
    fit: 'inside' | 'cover';
    quality: number;
};

export type ProcessedImage = { data: Buffer; width: number; height: number };
