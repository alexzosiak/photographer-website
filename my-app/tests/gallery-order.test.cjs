const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/load-ts.cjs');
const a = 'a03a152c-b745-46e7-9e44-047ee95a504a';
const b = 'b03a152c-b745-46e7-9e44-047ee95a504a';
const c = 'c03a152c-b745-46e7-9e44-047ee95a504a';

function harness({ current = [a, b, c], failUpdate = false, rowCount = 3 } = {}) {
    const calls = [];
    const client = {
        async query(sql, values) {
            calls.push({ sql, values });
            if (sql.startsWith('SELECT')) return { rows: current.map(id => ({ id })) };
            if (sql.includes('UPDATE galleries')) {
                if (failUpdate) throw new Error('Simulated failure');
                return { rowCount };
            }
            return { rows: [] };
        },
        release() { calls.push({ sql: 'RELEASE' }); },
    };
    const { PATCH } = load('src/app/api/admin/galleries/reorder/route.ts', {
        '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
        '@/lib/db': { pool: { connect: async () => client } },
    });
    return { calls, save: (body = { ids: [c, a, b], previousIds: [a, b, c] }) => PATCH(new Request('https://photo.example/api/admin/galleries/reorder', {
        method: 'PATCH', body: JSON.stringify(body),
    })) };
}

test('gallery reorder serializes with inserts/deletes and commits only position changes', async () => {
    const h = harness();
    assert.equal((await h.save()).status, 200);
    assert.equal(h.calls[0].sql, 'BEGIN');
    assert.equal(h.calls[1].sql, 'LOCK TABLE galleries IN SHARE ROW EXCLUSIVE MODE');
    assert.match(h.calls[2].sql, /ORDER BY sort_order ASC, created_at DESC, id ASC/);
    const update = h.calls.find(({ sql }) => sql.includes('UPDATE galleries'));
    assert.deepEqual(update.values, [[c, a, b]]);
    assert.match(update.sql, /WITH ORDINALITY/);
    assert.ok(!/cover_key|slug|DELETE|photos/.test(update.sql));
    assert.deepEqual(h.calls.slice(-2).map(call => call.sql), ['COMMIT', 'RELEASE']);
});

test('stale order, new galleries and removed galleries return conflicts without writing', async () => {
    for (const current of [[b, a, c], [a, b, c, 'd03a152c-b745-46e7-9e44-047ee95a504a'], [a, b]]) {
        const h = harness({ current });
        assert.equal((await h.save()).status, 409);
        assert.ok(!h.calls.some(({ sql }) => sql.includes('UPDATE galleries')));
        assert.deepEqual(h.calls.slice(-2).map(call => call.sql), ['ROLLBACK', 'RELEASE']);
    }
});

test('gallery reorder rejects malformed, duplicate, partial and foreign IDs before SQL', async () => {
    for (const body of [null, [], {}, { ids: [], previousIds: [] },
        { ids: [a, a, b], previousIds: [a, b, c] }, { ids: [a], previousIds: [a, b, c] },
        { ids: ['invalid'], previousIds: ['invalid'] }, { ids: [a, b, c], previousIds: [a, b, b] },
        { ids: [a, b, 'd03a152c-b745-46e7-9e44-047ee95a504a'], previousIds: [a, b, c] }]) {
        const h = harness();
        assert.equal((await h.save(body)).status, 400);
        assert.deepEqual(h.calls, []);
    }
});

test('failed or incomplete gallery reorder rolls back and releases its connection', async () => {
    for (const options of [{ failUpdate: true }, { rowCount: 2 }]) {
        const h = harness(options);
        assert.equal((await h.save()).status, 500);
        assert.ok(!h.calls.some(({ sql }) => sql === 'COMMIT'));
        assert.deepEqual(h.calls.slice(-2).map(call => call.sql), ['ROLLBACK', 'RELEASE']);
    }
});

test('public gallery reads use the saved order with deterministic ties', async () => {
    let query;
    const { getGalleries } = load('src/lib/galleries.ts', {
        '@/lib/db': { pool: { query: async sql => {
            query = sql;
            return { rows: [{ id: c, cover_key: 'covers/c.webp' }, { id: a, cover_key: null }] };
        } } },
    });
    const galleries = await getGalleries();
    assert.match(query, /ORDER BY g.sort_order ASC, g.created_at DESC, g.id ASC/);
    assert.deepEqual(galleries.map(gallery => gallery.id), [c, a]);
});
