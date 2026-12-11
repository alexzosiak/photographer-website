import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { getGalleries } from '@/lib/galleries';
import { isValidGallerySlug, GALLERY_SLUG_MESSAGE } from '@/lib/gallery-slug';

export async function GET() {
    try {
        const galleries = await getGalleries();

        return NextResponse.json({ galleries });
    } catch (error) {
        console.error('GET /api/galleries error:', error);

        return NextResponse.json(
            { error: 'Failed to load galleries' },
            { status: 500 },
        );
    }
}

export async function POST(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    try {
        const body = await request.json();

        const { title, slug, coverKey } = body;

        if (typeof title !== 'string' || !title.trim()) {
            return NextResponse.json(
                { error: 'Title and slug are required' },
                { status: 400 },
            );
        }
        if (!isValidGallerySlug(slug)) {
            return NextResponse.json({ error: GALLERY_SLUG_MESSAGE }, { status: 400 });
        }

        const galleryResult = await pool.query(
            `
        INSERT INTO galleries (title, slug, cover_key)
        VALUES ($1, $2, $3)
        RETURNING *
      `,
            [title.trim(), slug, coverKey || null],
        );

        const gallery = galleryResult.rows[0];

        return NextResponse.json({ gallery }, { status: 201 });
    } catch (error) {
        console.error('POST /api/galleries error:', error);

        return NextResponse.json(
            { error: 'Failed to create gallery' },
            { status: 500 },
        );
    }
}
