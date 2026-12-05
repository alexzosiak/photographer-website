import { authorizeAdminRequest } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { r2 } from '@/lib/r2';
import { pool } from '@/lib/db';

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;

    const body = await request.json().catch(() => null);
    if (typeof body?.alt !== 'string' || body.alt.length > 1000) {
        return NextResponse.json({ error: 'Alt text must be a string of up to 1000 characters' }, { status: 400 });
    }
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return NextResponse.json({ error: 'Invalid photo ID' }, { status: 400 });
    }

    try {
        const result = await pool.query(
            'UPDATE photos SET alt = $1 WHERE id = $2 RETURNING id, alt',
            [body.alt.replace(/\s+/gu, ' ').trim(), id],
        );
        if (result.rows.length === 0) {
            return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
        }
        return NextResponse.json({ photo: result.rows[0] });
    } catch (error) {
        console.error('PATCH photo error:', error);
        return NextResponse.json({ error: 'Failed to save alt text' }, { status: 500 });
    }
}

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    try {
        const { id } = await params;

        const photoResult = await pool.query(
            `
      SELECT preview_key, display_key
      FROM photos
      WHERE id = $1
      `,
            [id],
        );

        if (photoResult.rows.length === 0) {
            return NextResponse.json(
                { error: 'Photo not found' },
                { status: 404 },
            );
        }

        const photo = photoResult.rows[0];
        const keys = [photo.preview_key, photo.display_key];

        const deletion = await r2.send(
            new DeleteObjectsCommand({
                Bucket: process.env.R2_BUCKET_NAME!,
                Delete: { Objects: keys.map((Key) => ({ Key })) },
            }),
        );
        if (deletion.Errors?.length)
            throw new Error('Failed to delete photo files');

        await pool.query(
            `
      DELETE FROM photos
      WHERE id = $1
      `,
            [id],
        );

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('DELETE photo error:', error);

        return NextResponse.json(
            { error: 'Failed to delete photo' },
            { status: 500 },
        );
    }
}
