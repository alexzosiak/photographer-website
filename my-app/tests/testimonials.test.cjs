const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const sharp = require('sharp');

test('admin responses preserve JSON errors and explain HTML failures without a JSON parsing error', async () => {
    const { readAdminApiResponse } = load('src/lib/admin-api-response.ts', {});
    const payload = { testimonial: { id: 'saved' } };
    assert.deepEqual(await readAdminApiResponse(Response.json(payload)), payload);
    await assert.rejects(readAdminApiResponse(Response.json({ error: 'Photo is invalid' }, { status: 400 })), /Photo is invalid/);
    for (const [status, message] of [[500, /HTTP 500/], [404, /endpoint was not found/], [413, /too large/], [401, /Sign in again/]]) {
        await assert.rejects(readAdminApiResponse(new Response('<!DOCTYPE html>', { status, headers: { 'content-type': 'text/html' } })), message);
    }
    await assert.rejects(readAdminApiResponse(new Response('<!DOCTYPE html>', { status: 502, headers: { 'content-type': 'application/json' } })), /HTTP 502/);
    await assert.rejects(readAdminApiResponse(Response.json(null)), /unexpected response/);
    await assert.rejects(readAdminApiResponse(Response.json([])), /unexpected response/);
    await assert.rejects(readAdminApiResponse(new Response('Request Entity Too Large', { status: 413 })), /too large/);
});

function load(relative, mocks) {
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

const id = 'a03a152c-b745-46e7-9e44-047ee95a504a';
const context = (value = id) => ({ params: Promise.resolve({ id: value }) });
const existing = { id, name: 'Andrew and Pippa', text: 'Original review', location: 'Dublin', image_key: 'testimonials/previous.webp', width: 800, height: 1200 };

function harness({ missing = false, failPut = false, failSave = false, failDelete = false } = {}) {
    const calls = [];
    const puts = [];
    const removed = [];
    let released = false;
    const client = {
        query: async (sql, values) => {
            calls.push({ sql, values });
            if (sql.includes('FOR UPDATE')) return { rows: missing ? [] : [existing] };
            if (sql.includes('INSERT INTO testimonials') || sql.includes('UPDATE testimonials')) {
                if (failSave) throw new Error('Simulated database failure');
                return { rows: [{ id, name: values[0], text: values[1], location: values[2], image_key: values[3], width: values[4], height: values[5] }] };
            }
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
                if (failPut) throw new Error('Simulated upload failure');
            } },
            deleteR2Keys: async (keys) => {
                if (failDelete) throw new Error('Simulated deletion failure');
                removed.push(...keys);
                calls.push({ sql: 'DELETE R2', values: keys });
            },
        },
    };
    return {
        creation: load('src/app/api/admin/testimonials/route.ts', mocks),
        entry: load('src/app/api/admin/testimonials/[id]/route.ts', mocks),
        calls, puts, removed, released: () => released,
    };
}

async function request(method = 'POST', fields = {}, withImage = method === 'POST') {
    const form = new FormData();
    form.set('name', fields.name ?? '  Andrew   and Pippa  ');
    form.set('text', fields.text ?? '  Beautiful photographs!\nA lovely experience.  ');
    form.set('location', fields.location ?? '  Dublin,   Ireland ');
    if (withImage) {
        const bytes = fields.bytes ?? await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#738f9c' } }).jpeg().toBuffer();
        form.set('image', new File([bytes], 'source.jpg', { type: 'image/jpeg' }));
    }
    return new Request('https://photo.example/api/admin/testimonials', { method, body: form });
}

test('creation stores all four fields and exactly one proportional WebP without an original', async () => {
    const h = harness();
    const response = await h.creation.POST(await request());
    assert.equal(response.status, 201);
    const { testimonial } = await response.json();
    assert.equal(testimonial.name, 'Andrew and Pippa');
    assert.equal(testimonial.location, 'Dublin, Ireland');
    assert.equal(testimonial.text, 'Beautiful photographs!\nA lovely experience.');
    assert.equal(h.puts.length, 1);
    assert.match(testimonial.image_key, /^testimonials\/[0-9a-f-]+\.webp$/);
    assert.equal(h.puts[0].Key, testimonial.image_key);
    assert.equal(h.puts[0].ContentType, 'image/webp');
    assert.equal(h.puts[0].CacheControl, 'public, max-age=31536000, immutable');
    const image = await sharp(h.puts[0].Body).metadata();
    assert.deepEqual([image.width, image.height, image.format], [2600, 1733, 'webp']);
    assert.deepEqual([testimonial.width, testimonial.height], [2600, 1733]);
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
    assert.equal(h.released(), true);
});

test('text-only editing keeps the original photo and dimensions', async () => {
    const h = harness();
    const response = await h.entry.PATCH(await request('PATCH'), context());
    assert.equal(response.status, 200);
    const { testimonial } = await response.json();
    assert.equal(testimonial.image_key, existing.image_key);
    assert.deepEqual([testimonial.width, testimonial.height], [800, 1200]);
    assert.deepEqual(h.puts, []);
    assert.deepEqual(h.removed, []);
    const update = h.calls.find(({ sql }) => sql.includes('UPDATE testimonials'));
    assert.equal(update.values[6], id);
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
});

test('replacement commits the new photo before deleting the previous one', async () => {
    const h = harness();
    const response = await h.entry.PATCH(await request('PATCH', {}, true), context());
    assert.equal(response.status, 200);
    const { testimonial } = await response.json();
    assert.notEqual(testimonial.image_key, existing.image_key);
    assert.deepEqual(h.removed, [existing.image_key]);
    const commit = h.calls.findIndex(({ sql }) => sql === 'COMMIT');
    const deletion = h.calls.findIndex(({ sql }) => sql === 'DELETE R2');
    assert.ok(deletion > commit);
});

for (const options of [{ failPut: true }, { failSave: true }]) {
    test(`failed save ${JSON.stringify(options)} rolls back and cleans up only the replacement`, async () => {
        const h = harness(options);
        const response = await h.entry.PATCH(await request('PATCH', {}, true), context());
        assert.equal(response.status, 500);
        assert.deepEqual(h.removed, [h.puts[0].Key]);
        assert.ok(!h.removed.includes(existing.image_key));
        assert.ok(h.calls.some(({ sql }) => sql === 'ROLLBACK'));
        assert.ok(!h.calls.some(({ sql }) => sql === 'COMMIT'));
        assert.equal(h.released(), true);
    });
}

test('invalid text, missing photo and malformed multipart forms do not reach storage', async () => {
    for (const fields of [{ name: ' ' }, { name: 'x'.repeat(201) }, { text: '' }, { text: 'x'.repeat(10001) }, { location: ' ' }, { location: 'x'.repeat(201) }]) {
        const h = harness();
        assert.equal((await h.creation.POST(await request('POST', fields, false))).status, 400);
        assert.deepEqual(h.calls, []);
        assert.deepEqual(h.puts, []);
    }
    const h = harness();
    assert.equal((await h.creation.POST(await request('POST', {}, false))).status, 400);
    assert.equal((await h.creation.POST(new Request('https://photo.example', { method: 'POST', body: 'invalid' }))).status, 400);
    assert.deepEqual(h.calls, []);
});

test('empty, oversized and invalid images are rejected without storing files', async () => {
    for (const [bytes, status] of [[Buffer.alloc(0), 413], [Buffer.alloc(50 * 1024 * 1024 + 1), 413], [Buffer.from('not an image'), 400]]) {
        const h = harness();
        assert.equal((await h.creation.POST(await request('POST', { bytes }))).status, status);
        assert.deepEqual(h.calls, []);
        assert.deepEqual(h.puts, []);
    }
});

test('editing a missing review does not upload a replacement', async () => {
    const h = harness({ missing: true });
    assert.equal((await h.entry.PATCH(await request('PATCH', {}, true), context())).status, 404);
    assert.deepEqual(h.puts, []);
    assert.equal(h.calls.at(-1).sql, 'ROLLBACK');
});

test('deletion removes the photo and review together', async () => {
    const h = harness();
    assert.equal((await h.entry.DELETE(new Request('https://photo.example', { method: 'DELETE' }), context())).status, 200);
    assert.deepEqual(h.removed, [existing.image_key]);
    const deletion = h.calls.find(({ sql }) => sql.includes('DELETE FROM testimonials'));
    assert.deepEqual(deletion.values, [id]);
    assert.equal(h.calls.at(-1).sql, 'COMMIT');
    assert.equal(h.released(), true);
});

test('a photo deletion failure preserves the database row', async () => {
    const h = harness({ failDelete: true });
    assert.equal((await h.entry.DELETE(new Request('https://photo.example'), context())).status, 500);
    assert.ok(!h.calls.some(({ sql }) => sql.includes('DELETE FROM testimonials')));
    assert.equal(h.calls.at(-1).sql, 'ROLLBACK');
});

test('malformed and missing review IDs return errors without deleting other files', async () => {
    const h = harness({ missing: true });
    assert.equal((await h.entry.DELETE(new Request('https://photo.example'), context())).status, 404);
    assert.deepEqual(h.removed, []);
    const invalid = harness();
    assert.equal((await invalid.entry.DELETE(new Request('https://photo.example'), context('invalid'))).status, 400);
    assert.equal((await invalid.entry.PATCH(await request('PATCH'), context('invalid'))).status, 400);
    assert.deepEqual(invalid.calls, []);
});
