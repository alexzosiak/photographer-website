import { pool } from '@/lib/db';

export type Testimonial = {
    id: string;
    name: string;
    text: string;
    location: string;
    image_key: string;
    width: number;
    height: number;
};

export async function getTestimonials(): Promise<Testimonial[]> {
    const result = await pool.query(`
        SELECT id, name, text, location, image_key, width, height FROM testimonials
        ORDER BY created_at DESC, id DESC
    `);
    return result.rows;
}
