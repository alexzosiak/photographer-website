const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(file, mocks = {}) {
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    });
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', outputText)((name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
        return require(name);
    }, mod, mod.exports);
    return mod.exports;
}
const id = 'a03a152c-b745-46e7-9e44-047ee95a504a';
const secondId = 'b03a152c-b745-46e7-9e44-047ee95a504a';
const request = (body) => new Request('https://photo.example/api/action', {
    method: 'PATCH', body: JSON.stringify(body),
});

test('gallery creation and editing reject unsafe slugs before database writes', async () => {
    const mocks = {
        '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
        '@/lib/galleries': {}, '@/lib/r2': {},
        '@/lib/db': { pool: new Proxy({}, { get() { throw new Error('Invalid slugs must not reach SQL'); } }) },
    };
    const create = load('src/app/api/galleries/route.ts', mocks).POST;
    const edit = load('src/app/api/admin/galleries/[id]/route.ts', mocks).PATCH;
    for (const slug of ['a/b', 'a?b', 'a#b', '../story', 'a%2fb', 'a b', '-story', 'story-', 'a--b', '', 'x'.repeat(121), null, 123]) {
        assert.equal((await create(request({ title: 'Wedding', slug }))).status, 400, String(slug));
        assert.equal((await edit(request({ title: 'Wedding', slug }), { params: Promise.resolve({ id }) })).status, 400, String(slug));
    }
    assert.equal((await create(request({ title: 'Wedding', slug: 'ABC' }))).status, 400);
    const { isValidGallerySlug } = load('src/lib/gallery-slug.ts');
    for (const slug of ['anna-john', 'story', '2026-12-11', 'x'.repeat(120)]) assert.equal(isValidGallerySlug(slug), true);
});

function reorderHarness({ failUpdate = false, missing = false, mixed = false } = {}) {
    const events = [];
    const client = {
        query: async (sql, values) => {
            events.push(sql);
            if (sql.startsWith('SELECT')) {
                assert.match(sql, /FOR UPDATE/);
                return { rows: missing ? [] : values[0].map((id, i) => ({ id, gallery_id: mixed ? `gallery-${i}` : 'gallery' })) };
            }
            if (failUpdate && sql.startsWith('UPDATE')) throw new Error('Write failed');
            return { rows: [] };
        },
        release: () => events.push('RELEASE'),
    };
    const route = load('src/app/api/photos/reorder/route.ts', {
        '@/lib/adminAuth': { authorizeAdminRequest: async () => null },
        '@/lib/db': { pool: {
            query() { throw new Error('Transaction must use its dedicated connection'); },
            connect: async () => { events.push('CONNECT'); return client; },
        } },
    });
    return { events, save: (photos) => route.PATCH(request({ photos })) };
}
const order = [{ id, sortOrder: 1 }, { id: secondId, sortOrder: 2 }];

test('photo reordering commits on one connection and always releases it', async () => {
    const h = reorderHarness();
    assert.equal((await h.save(order)).status, 200);
    assert.deepEqual(h.events.slice(0, 2), ['CONNECT', 'BEGIN']);
    assert.deepEqual(h.events.slice(-2), ['COMMIT', 'RELEASE']);
});

test('photo reordering rolls back failed writes, missing photos and mixed galleries', async (t) => {
    t.mock.method(console, 'error', () => {});
    for (const config of [{ failUpdate: true }, { missing: true }, { mixed: true }]) {
        const h = reorderHarness(config);
        assert.equal((await h.save(order)).status, config.failUpdate ? 500 : 409);
        assert.deepEqual(h.events.slice(-2), ['ROLLBACK', 'RELEASE']);
        assert.ok(!h.events.includes('COMMIT'));
    }
});

test('photo reordering rejects invalid IDs, duplicate positions and invalid orders before SQL', async () => {
    for (const photos of [null, [], [null], [{ id: 'bad', sortOrder: 1 }],
        [order[0], order[0]], [{ ...order[0], sortOrder: -1 }],
        [{ ...order[0], sortOrder: 1.5 }], [{ ...order[0], sortOrder: 2147483648 }],
        [order[0], { ...order[1], sortOrder: 1 }]]) {
        const h = reorderHarness();
        assert.equal((await h.save(photos)).status, 400);
        assert.deepEqual(h.events, []);
    }
});

test('contact rejects throttled enquiries and limiter failures without opening SMTP', async (t) => {
    t.mock.method(console, 'error', () => {});
    const original = process.env.SMTP_APP_PASSWORD;
    process.env.SMTP_APP_PASSWORD = 'test-password';
    try {
        for (const fails of [false, true]) {
            const route = load('src/app/api/contact/route.ts', {
                '@/lib/contact-rate-limit': { consumeContactAttempt: async () => {
                    if (fails) throw new Error('Database unavailable');
                    return 120;
                } },
                nodemailer: { createTransport() { throw new Error('Throttled requests must not send email'); } },
            });
            const response = await route.POST(request({ names: 'Visitor', email: 'visitor@example.com' }));
            assert.equal(response.status, fails ? 503 : 429);
            if (!fails) assert.equal(response.headers.get('Retry-After'), '120');
        }
    } finally {
        if (original === undefined) delete process.env.SMTP_APP_PASSWORD;
        else process.env.SMTP_APP_PASSWORD = original;
    }
});

test('contact limiter shares atomic quotas, hashes email, and rolls back rejected reservations', async () => {
    const buckets = new Map();
    const events = [];
    const pool = {
        query: async (sql) => { assert.match(sql, /CREATE TABLE IF NOT EXISTS/); },
        connect: async () => {
            let pending;
            return {
                query: async (sql, values) => {
                    events.push(sql);
                    if (sql === 'BEGIN') pending = new Map(buckets);
                    if (sql.includes('INSERT INTO')) {
                        assert.match(sql, /ON CONFLICT \(bucket\) DO UPDATE/);
                        assert.match(sql, /attempts < \$2/);
                        const count = pending.get(values[0]) || 0;
                        if (count >= values[1]) return { rows: [] };
                        pending.set(values[0], count + 1);
                        return { rows: [{ bucket: values[0] }] };
                    }
                    if (sql.includes('retry_after')) return { rows: [{ retry_after: 90 }] };
                    if (sql === 'COMMIT') { buckets.clear(); for (const entry of pending) buckets.set(...entry); }
                    return { rows: [] };
                },
                release: () => events.push('RELEASE'),
            };
        },
    };
    const first = load('src/lib/contact-rate-limit.ts', { '@/lib/db': { pool } });
    const second = load('src/lib/contact-rate-limit.ts', { '@/lib/db': { pool } });
    for (let i = 0; i < 3; i++) assert.equal(await first.consumeContactAttempt(' Visitor@Example.com '), 0);
    assert.equal(await second.consumeContactAttempt('visitor@example.com'), 90);
    assert.deepEqual(events.slice(-2), ['ROLLBACK', 'RELEASE']);
    assert.equal(buckets.get('global'), 3, 'rejected email must not consume global quota');
    assert.ok([...buckets.keys()].every((key) => !key.includes('@')));
    for (let i = 0; i < 27; i++) assert.equal(await second.consumeContactAttempt(`visitor${i}@example.com`), 0);
    assert.equal(await first.consumeContactAttempt('another@example.com'), 90);
    assert.equal(buckets.get('global'), 30);
});
