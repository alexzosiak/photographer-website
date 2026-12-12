import { NextResponse } from 'next/server';
import { authorizeAdminRequest } from '@/lib/adminAuth';
import { pool } from '@/lib/db';

function validIds(value: unknown): value is string[] {
    return Array.isArray(value) && value.length > 0 && value.length <= 1000 &&
        value.every(id => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) &&
        new Set(value).size === value.length;
}

export async function PATCH(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    let body;
    try {
        if (Number(request.headers.get('content-length')) > 100_000) return NextResponse.json({ error: 'Too many galleries.' }, { status: 413 });
        const text = await request.text();
        if (Buffer.byteLength(text, 'utf8') > 100_000) return NextResponse.json({ error: 'Too many galleries.' }, { status: 413 });
        body = JSON.parse(text);
    } catch { return NextResponse.json({ error: 'Invalid gallery order.' }, { status: 400 }); }
    const { ids, previousIds } = body ?? {};
    if (!validIds(ids) || !validIds(previousIds) || ids.length !== previousIds.length ||
        ids.some(id => !previousIds.includes(id))) {
        return NextResponse.json({ error: 'Provide each gallery exactly once.' }, { status: 400 });
    }
    let client;
    let committed = false;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        // Serialize ordering with inserts/deletes as well as other reorder saves.
        await client.query('LOCK TABLE galleries IN SHARE ROW EXCLUSIVE MODE');
        const current = await client.query('SELECT id FROM galleries ORDER BY sort_order ASC, created_at DESC, id ASC');
        if (current.rows.length !== previousIds.length || current.rows.some((row, index) => row.id !== previousIds[index])) {
            await client.query('ROLLBACK');
            return NextResponse.json({ error: 'The gallery list has changed. Refresh the page before reordering again.' }, { status: 409 });
        }
        const result = await client.query(`
            UPDATE galleries AS gallery SET sort_order = ordering.position::INTEGER
            FROM unnest($1::UUID[]) WITH ORDINALITY AS ordering(id, position)
            WHERE gallery.id = ordering.id
            RETURNING gallery.id
        `, [ids]);
        if (result.rowCount !== ids.length) throw new Error('Incomplete gallery order update');
        await client.query('COMMIT');
        committed = true;
        return NextResponse.json({ success: true });
    } catch {
        if (client && !committed) await client.query('ROLLBACK').catch(() => {});
        return NextResponse.json({ error: 'Unable to save gallery order. Please try again.' }, { status: 500 });
    } finally { client?.release(); }
}
