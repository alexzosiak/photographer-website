import { NextResponse } from 'next/server';
import { authorizeAdminRequest } from '@/lib/adminAuth';
import { pool } from '@/lib/db';
import { deleteR2Keys } from '@/lib/r2';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return NextResponse.json({ error: 'Invalid photo ID' }, { status: 400 });
    }

    let client;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(810012)');
        const result = await client.query('SELECT image_key FROM intro WHERE id = $1 FOR UPDATE', [id]);
        if (result.rows.length === 0) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
        }
        await deleteR2Keys([result.rows[0].image_key]);
        await client.query('DELETE FROM intro WHERE id = $1', [id]);
        // Keep the remaining order contiguous so the next upload is appended.
        await client.query(`
            UPDATE intro AS photo SET sort_order = ordered.position::integer
            FROM (SELECT id, row_number() OVER (ORDER BY sort_order) AS position FROM intro) AS ordered
            WHERE photo.id = ordered.id
        `);
        await client.query('COMMIT');
        return NextResponse.json({ success: true });
    } catch (error) {
        if (client) await client.query('ROLLBACK');
        console.error('DELETE intro error:', error);
        return NextResponse.json({ error: 'Failed to delete photo' }, { status: 500 });
    } finally {
        client?.release();
    }
}
