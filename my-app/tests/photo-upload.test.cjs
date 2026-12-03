const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const sharp = require('sharp');

function load(relative, mocks) {
    const filename = path.resolve(relative);
    const source = fs.readFileSync(filename, 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    });
    const mod = { exports: {} };
    const localRequire = (name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
        return require(name);
    };
    new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
    return mod.exports;
}

const galleryId = 'c03a152c-b745-46e7-9e44-047ee95a504a';
const source = sharp({ create: { width: 1200, height: 1800, channels: 3, background: '#738f9c' } }).jpeg().toBuffer();
async function request(fields = {}) {
    const data = new FormData();
    data.set('type', fields.type || 'photo');
    data.set('galleryId', fields.galleryId ?? galleryId);
    data.set('slug', fields.slug || 'story');
    data.set('file', new File([fields.bytes ?? await source], 'source.jpg', { type: 'image/jpeg' }));
    return new Request('https://photo.example/api/upload', { method: 'POST', body: data });
}

function uploadHarness({ failPut = false, failInsert = false, missingGallery = false } = {}) {
    const puts = [];
    const cleanup = [];
    const inserts = [];
    const events = [];
    const mocks = {
        '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
        '@/lib/r2': {
            r2: { send: async (command) => {
                puts.push(command.input);
                if (failPut && puts.length === 2) throw new Error('Simulated R2 failure');
                events.push('put');
                return {};
            } },
            deleteR2Keys: async (keys) => cleanup.push(...keys),
        },
        '@/lib/db': { pool: { query: async (sql, values) => {
            if (sql.includes('SELECT id, slug FROM galleries')) return { rows: missingGallery ? [] : [{ id: galleryId, slug: 'story' }] };
            assert.match(sql, /INSERT INTO photos/);
            events.push('insert');
            inserts.push(values);
            if (failInsert) throw new Error('Simulated database failure');
            return { rows: [{ id: 'new-photo', gallery_id: values[0], preview_key: values[1], display_key: values[2], width: values[3], height: values[4] }] };
        } } },
    };
    return { route: load('src/app/api/upload/route.ts', mocks), puts, cleanup, inserts, events };
}

test('album upload stores exactly two WebP files and inserts their keys without an original', async () => {
    const h = uploadHarness();
    const response = await h.route.POST(await request());
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.equal(h.puts.length, 2);
    assert.deepEqual(h.events, ['put', 'put', 'insert']);
    assert.equal(h.inserts.length, 1);
    assert.match(result.photo.preview_key, /^galleries\/story\/preview\/[^/]+\.webp$/);
    assert.match(result.photo.display_key, /^galleries\/story\/display\/[^/]+\.webp$/);
    assert.equal(path.basename(result.photo.preview_key), path.basename(result.photo.display_key));
    assert.equal(Object.hasOwn(result.photo, 'key'), false);
    for (const put of h.puts) {
        assert.equal(put.ContentType, 'image/webp');
        assert.equal((await sharp(put.Body).metadata()).format, 'webp');
        assert.notDeepEqual(put.Body, await source);
    }
    assert.equal((await sharp(h.puts[0].Body).metadata()).height, 800);
    assert.equal((await sharp(h.puts[1].Body).metadata()).height, 1800);
    assert.deepEqual(h.cleanup, []);
});

test('album photo paths use the saved gallery slug rather than a submitted slug', async () => {
    const h = uploadHarness();
    const response = await h.route.POST(await request({ slug: 'different-story' }));
    assert.equal(response.status, 201);
    const { photo } = await response.json();
    assert.match(photo.preview_key, /^galleries\/story\/preview\//);
    assert.match(photo.display_key, /^galleries\/story\/display\//);
});

test('a failed R2 upload cleans up both keys and does not create a database record', async (t) => {
    t.mock.method(console, 'error', () => {});
    const h = uploadHarness({ failPut: true });
    assert.equal((await h.route.POST(await request())).status, 500);
    assert.equal(h.puts.length, 2);
    assert.deepEqual(h.cleanup, h.puts.map((put) => put.Key));
    assert.equal(h.inserts.length, 0);
});

test('a failed database insert cleans up both uploaded versions', async (t) => {
    t.mock.method(console, 'error', () => {});
    const h = uploadHarness({ failInsert: true });
    assert.equal((await h.route.POST(await request())).status, 500);
    assert.equal(h.inserts.length, 1);
    assert.deepEqual(h.cleanup, h.puts.map((put) => put.Key));
});

test('missing galleries, malformed IDs and empty files do not upload files', async () => {
    const missing = uploadHarness({ missingGallery: true });
    assert.equal((await missing.route.POST(await request())).status, 404);
    assert.equal(missing.puts.length, 0);
    const invalid = uploadHarness();
    assert.equal((await invalid.route.POST(await request({ galleryId: 'invalid' }))).status, 400);
    assert.equal((await invalid.route.POST(await request({ bytes: Buffer.alloc(0) }))).status, 413);
    assert.equal(invalid.puts.length, 0);
});

test('covers remain a single optimized image without an album photo record', async () => {
    const h = uploadHarness();
    const response = await h.route.POST(await request({ type: 'cover' }));
    assert.equal(response.status, 200);
    assert.equal(h.puts.length, 1);
    assert.match((await response.json()).key, /^covers\/story\/[^/]+\.webp$/);
    const metadata = await sharp(h.puts[0].Body).metadata();
    assert.deepEqual([metadata.width, metadata.height, metadata.format], [1200, 1200, 'webp']);
    assert.equal(h.inserts.length, 0);
});

test('photo deletion removes both versions before deleting the row', async () => {
    const events = [];
    let removed;
    const route = load('src/app/api/photos/[id]/route.ts', {
        '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
        '@/lib/db': { pool: { query: async (sql) => {
            if (sql.includes('SELECT')) return { rows: [{ preview_key: 'preview.webp', display_key: 'display.webp' }] };
            events.push('database');
            return {};
        } } },
        '@/lib/r2': { r2: { send: async (command) => {
            removed = command.input.Delete.Objects.map((object) => object.Key);
            events.push('r2');
            return {};
        } } },
    });
    assert.equal((await route.DELETE(new Request('https://photo.example/api/photos/id'), { params: Promise.resolve({ id: 'photo-id' }) })).status, 200);
    assert.deepEqual(removed, ['preview.webp', 'display.webp']);
    assert.deepEqual(events, ['r2', 'database']);
});

for (const [file, params, getter] of [
    ['admin/galleries/[id]', { id: galleryId }, 'getGalleryById'],
    ['galleries/[slug]', { slug: 'story' }, 'getGalleryBySlug'],
]) {
    test(`${file} deletion removes the cover and both versions for every photo`, async () => {
        let removed;
        let deletedId;
        const route = load(`src/app/api/${file}/route.ts`, {
            '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
            '@/lib/galleries': { [getter]: async () => ({
                gallery: { id: galleryId, cover_key: 'cover.webp' },
                photos: [{ preview_key: 'a/preview.webp', display_key: 'a/display.webp' }, { preview_key: 'b/preview.webp', display_key: 'b/display.webp' }],
            }) },
            '@/lib/r2': { deleteR2Keys: async (keys) => { removed = keys; } },
            '@/lib/db': { pool: { query: async (sql, values) => {
                assert.match(sql, /DELETE FROM galleries/);
                assert.ok(removed);
                deletedId = values[0];
            } } },
        });
        const response = await route.DELETE(new Request('https://photo.example'), { params: Promise.resolve(params) });
        assert.equal(response.status, 200);
        assert.equal(deletedId, galleryId);
        assert.deepEqual(removed, ['cover.webp', 'a/preview.webp', 'a/display.webp', 'b/preview.webp', 'b/display.webp']);
    });
}
