import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';
import { deleteR2Keys } from '@/lib/r2';
import { getGalleryBySlug } from '@/lib/galleries';

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Context) {
    const { slug } = await params;
    const data = await getGalleryBySlug(slug);
    if (!data) return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
    return NextResponse.json(data);
}

export async function DELETE(request: Request, { params }: Context) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    try {
        const { slug } = await params;
        const data = await getGalleryBySlug(slug);
        if (!data) return NextResponse.json({ error: 'Gallery not found' }, { status: 404 });
        await deleteR2Keys([
            ...(data.gallery.cover_key ? [data.gallery.cover_key] : []),
            ...data.photos.flatMap((photo) => [photo.preview_key, photo.display_key]),
        ]);
        await pool.query('DELETE FROM galleries WHERE id = $1', [data.gallery.id]);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('DELETE gallery error:', error);
        return NextResponse.json({ error: 'Failed to delete gallery' }, { status: 500 });
    }
}
