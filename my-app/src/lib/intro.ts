import { pool } from '@/lib/db';

export type IntroPhoto = {
    id: string;
    alt: string;
    image_key: string;
    width: number;
    height: number;
    sort_order: number;
};

export async function getIntroPhotos(): Promise<IntroPhoto[]> {
    const result = await pool.query(`
        SELECT id, alt, image_key, width, height, sort_order FROM intro
        ORDER BY sort_order ASC
    `);
    return result.rows;
}
