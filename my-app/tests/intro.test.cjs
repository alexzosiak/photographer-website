const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const sharp = require('sharp');

function load(relative, mocks = {}) {
    const source = fs.readFileSync(path.resolve(relative), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    });
    const mod = { exports: {} };
    function localRequire(name) {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
        return require(name);
    }
    new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
    return mod.exports;
}

const idA = 'a03a152c-b745-46e7-9e44-047ee95a504a';
const idB = 'b03a152c-b745-46e7-9e44-047ee95a504a';
const context = (id = idA) => ({ params: Promise.resolve({ id }) });
const { createIntroImage } = load('src/lib/intro-image.ts');

for (const [width, height, orientation, expected] of [
    [4000, 6000, undefined, [1733, 2600]],
    [3000, 2000, undefined, [2600, 1733]],
    [1200, 800, 6, [800, 1200]],
    [320, 200, undefined, [320, 200]],
]) {
    test(`Intro ${width}x${height}, rotation ${orientation || 1}: one proportional WebP`, async () => {
        let pipeline = sharp({ create: { width, height, channels: 3, background: '#738f9c' } }).jpeg();
        if (orientation) pipeline = pipeline.withMetadata({ orientation });
        const source = await pipeline.toBuffer();
        const image = await createIntroImage(source);
        const metadata = await sharp(image.data).metadata();
        assert.deepEqual([metadata.width, metadata.height], expected);
        assert.deepEqual([image.width, image.height], expected);
        assert.equal(metadata.format, 'webp');
        assert.equal(metadata.orientation, undefined);
    });
}

function harness({ full = false, failPut = false, failInsert = false, failDelete = false, failAlt = false } = {}) {
    const calls = [];
    const puts = [];
    const removed = [];
    let released = false;
    const client = {
        query: async (sql, values) => {
            calls.push({ sql, values });
            if (sql.includes('generate_series')) return { rows: full ? [] : [{ position: 3 }] };
            if (sql.includes('INSERT INTO intro')) {
                if (failInsert) throw new Error('Simulated database failure');
                return { rows: [{ id: values[0], image_key: values[1], alt: '', width: values[2], height: values[3], sort_order: values[4] }] };
            }
            if (sql.includes('SET alt = changes.alt')) {
                if (failAlt) throw new Error('Simulated alt update failure');
                return { rows: JSON.parse(values[0]) };
            }
            if (sql === 'SELECT id FROM intro') return { rows: [{ id: idA }, { id: idB }] };
            if (sql.includes('SELECT image_key')) return { rows: values[0] === idA ? [{ image_key: `intro/${idA}.webp` }] : [] };
            return { rows: [] };
        },
        release: () => { released = true; },
    };
    const mocks = {
        '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
        '@/lib/db': { pool: { connect: async () => client } },
        '@/lib/r2': {
            r2: { send: async (command) => {
                puts.push(command.input);
                if (failPut) throw new Error('Simulated R2 failure');
            } },
            deleteR2Keys: async (keys) => {
                if (failDelete) throw new Error('Simulated delete failure');
                removed.push(...keys);
                calls.push({ sql: 'DELETE R2' });
            },
        },
    };
    return { route: load('src/app/api/admin/intro/route.ts', mocks),
        deletion: load('src/app/api/admin/intro/[id]/route.ts', mocks),
        calls, puts, removed, released: () => released };
}

async function uploadRequest(bytes) {
    const form = new FormData();
    form.append('file', new File([bytes ?? await sharp({ create: { width: 400, height: 600, channels: 3, background: 'white' } }).jpeg().toBuffer()], 'photo.jpg'));
    return new Request('https://photo.example/api/admin/intro', { method: 'POST', body: form });
}
function orderRequest(ids) {
    return new Request('https://photo.example/api/admin/intro', { method: 'PATCH', body: JSON.stringify({ ids }) });
}

test('upload stores exactly one processed WebP, then publishes its row', async () => {
    const h = harness();
    const response = await h.route.POST(await uploadRequest());
    assert.equal(response.status, 201);
    const { photo } = await response.json();
    assert.equal(h.puts.length, 1);
    assert.match(h.puts[0].Key, /^intro\/[0-9a-f-]+\.webp$/);
    assert.equal(photo.image_key, h.puts[0].Key);
    assert.equal(h.puts[0].ContentType, 'image/webp');
    assert.equal(h.puts[0].CacheControl, 'public, max-age=31536000, immutable');
    const metadata = await sharp(h.puts[0].Body).metadata();
    assert.deepEqual([metadata.width, metadata.height, metadata.format], [400, 600, 'webp']);
    assert.equal(h.calls[0].sql, 'BEGIN');
    assert.match(h.calls[1].sql, /pg_advisory_xact_lock/);
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
    assert.deepEqual(h.removed, []);
    assert.equal(h.released(), true);
});

test('full Intro rejects a thirteenth upload before storing a file', async () => {
    const h = harness({ full: true });
    assert.equal((await h.route.POST(await uploadRequest())).status, 409);
    assert.equal(h.puts.length, 0);
    assert.equal(h.calls.at(-1).sql, 'ROLLBACK');
    assert.equal(h.released(), true);
});

for (const failure of ['failPut', 'failInsert']) {
    test(`${failure} rolls back and cleans up the attempted WebP`, async () => {
        const h = harness({ [failure]: true });
        assert.equal((await h.route.POST(await uploadRequest())).status, 500);
        assert.deepEqual(h.removed, [h.puts[0].Key]);
        assert.ok(h.calls.some(({ sql }) => sql === 'ROLLBACK'));
        assert.ok(!h.calls.some(({ sql }) => sql === 'COMMIT'));
        assert.equal(h.released(), true);
    });
}

test('empty and invalid input cannot create files or database rows', async () => {
    for (const [bytes, status] of [[Buffer.alloc(0), 413], [Buffer.from('not an image'), 400]]) {
        const h = harness();
        assert.equal((await h.route.POST(await uploadRequest(bytes))).status, status);
        assert.deepEqual(h.puts, []);
        assert.deepEqual(h.calls, []);
    }
});

test('reorder updates every position in one locked transaction', async () => {
    const h = harness();
    assert.equal((await h.route.PATCH(orderRequest([idB, idA]))).status, 200);
    const update = h.calls.find(({ sql }) => sql.includes('UPDATE intro'));
    assert.deepEqual(update.values, [[idB, idA]]);
    assert.match(update.sql, /WITH ORDINALITY/);
    assert.match(h.calls[1].sql, /pg_advisory_xact_lock/);
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
    assert.equal(h.released(), true);
});

test('stale photo set rejects reorder without changing positions', async () => {
    const h = harness();
    assert.equal((await h.route.PATCH(orderRequest([idA]))).status, 409);
    assert.ok(!h.calls.some(({ sql }) => sql.includes('UPDATE intro')));
    assert.equal(h.calls.at(-1).sql, 'ROLLBACK');
});

test('duplicate, malformed and oversized order lists are rejected before database access', async () => {
    for (const ids of [null, {}, [idA, idA], ['invalid'], Array(13).fill(idA)]) {
        const h = harness();
        assert.equal((await h.route.PATCH(orderRequest(ids))).status, 400);
        assert.deepEqual(h.calls, []);
    }
});

test('deletion removes the stored file, deletes the row and compacts order', async () => {
    const h = harness();
    const response = await h.deletion.DELETE(new Request('https://photo.example', { method: 'DELETE' }), context());
    assert.equal(response.status, 200);
    assert.deepEqual(h.removed, [`intro/${idA}.webp`]);
    const rowIndex = h.calls.findIndex(({ sql }) => sql.includes('DELETE FROM intro'));
    const fileIndex = h.calls.findIndex(({ sql }) => sql === 'DELETE R2');
    assert.ok(fileIndex < rowIndex);
    assert.ok(h.calls.some(({ sql }) => sql.includes('row_number()')));
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
    assert.equal(h.released(), true);
});

test('a storage deletion failure keeps the database row', async () => {
    const h = harness({ failDelete: true });
    assert.equal((await h.deletion.DELETE(new Request('https://photo.example'), context())).status, 500);
    assert.ok(!h.calls.some(({ sql }) => sql.includes('DELETE FROM intro')));
    assert.equal(h.calls.at(-1).sql, 'ROLLBACK');
});

test('missing or malformed photo IDs do not delete files', async () => {
    for (const [id, status] of [[idB, 404], ['invalid', 400]]) {
        const h = harness();
        assert.equal((await h.deletion.DELETE(new Request('https://photo.example'), context(id))).status, status);
        assert.deepEqual(h.removed, []);
    }
});

function photoRequest(photos) {
    return new Request('https://photo.example/api/admin/intro', { method: 'PATCH', body: JSON.stringify({ photos }) });
}

test('Intro saves alt text and order together, normalizes spaces and allows clearing', async () => {
    const h = harness();
    const response = await h.route.PATCH(photoRequest([
        { id: idB, alt: '  Наречені  біля\u00a0\u00a0моря\n  ' },
        { id: idA, alt: '' },
    ]));
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).photos, [
        { id: idB, alt: 'Наречені біля моря' }, { id: idA, alt: '' },
    ]);
    const order = h.calls.find(({ sql }) => sql.includes('SET sort_order'));
    assert.deepEqual(order.values, [[idB, idA]]);
    const alt = h.calls.find(({ sql }) => sql.includes('SET alt'));
    assert.deepEqual(JSON.parse(alt.values[0]), [
        { id: idB, alt: 'Наречені біля моря' }, { id: idA, alt: '' },
    ]);
    assert.equal(h.calls[0].sql, 'BEGIN');
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
    assert.deepEqual(h.puts, []);
    assert.deepEqual(h.removed, []);
});

test('Intro rejects invalid alt text and IDs before writing changes', async () => {
    for (const photos of [null, {}, [null], [{ id: idA }], [{ id: idA, alt: 1 }],
        [{ id: idA, alt: 'x'.repeat(1001) }], [{ id: 'invalid', alt: 'Valid text' }],
        [{ id: idA, alt: '' }, { id: idA, alt: '' }]]) {
        const h = harness();
        assert.equal((await h.route.PATCH(photoRequest(photos))).status, 400);
        assert.deepEqual(h.calls, []);
    }
});

test('Intro rolls back the order as well if alt saving fails', async () => {
    const h = harness({ failAlt: true });
    assert.equal((await h.route.PATCH(photoRequest([
        { id: idB, alt: 'New text' }, { id: idA, alt: '' },
    ]))).status, 500);
    assert.equal(h.calls.at(-1).sql, 'ROLLBACK');
    assert.ok(!h.calls.some(({ sql }) => sql === 'COMMIT'));
    assert.equal(h.released(), true);
});
