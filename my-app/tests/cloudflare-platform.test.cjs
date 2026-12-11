const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { load } = require('./helpers/load-ts.cjs');

function imageHarness() {
    const calls = [];
    const images = {
        info: async (stream) => {
            const bytes = Buffer.from(await new Response(stream).arrayBuffer());
            const info = await sharp(bytes).metadata();
            return { width: info.width, height: info.height, format: `image/${info.format}` };
        },
        input: (stream) => ({ transform: (options) => ({ output: async (output) => {
            calls.push({ options, output });
            const bytes = Buffer.from(await new Response(stream).arrayBuffer());
            const data = await sharp(bytes).rotate()
                .resize(options.width, options.height, { fit: options.fit === 'scale-down' ? 'inside' : 'cover', withoutEnlargement: true })
                .webp({ quality: output.quality }).toBuffer();
            return { response: () => new Response(data) };
        } }) }),
    };
    return {
        calls,
        ...load('src/lib/platform/images.cloudflare.ts', {
            '@opennextjs/cloudflare': { getCloudflareContext: () => ({ env: { IMAGES: images } }) },
        }),
    };
}

test('Cloudflare image adapter preserves dimensions, orientation and no-enlargement contracts', async () => {
    const h = imageHarness();
    for (const [width, height, orientation, expected] of [
        [4000, 6000, 1, [1733, 2600]], [1200, 800, 6, [800, 1200]], [320, 200, 1, [320, 200]],
    ]) {
        const source = await sharp({ create: { width, height, channels: 3, background: '#738f9c' } }).jpeg().withMetadata({ orientation }).toBuffer();
        const image = await h.processImage(source, { width: 2600, height: 2600, fit: 'inside', quality: 85 });
        assert.deepEqual([image.width, image.height], expected);
        assert.equal((await sharp(image.data).metadata()).format, 'webp');
        assert.equal(h.calls.at(-1).options.fit, 'scale-down');
    }
    const cover = await sharp({ create: { width: 320, height: 200, channels: 3, background: '#738f9c' } }).jpeg().toBuffer();
    await h.processImage(cover, { width: 1200, height: 1200, fit: 'cover', quality: 82 });
    assert.equal(h.calls.at(-1).options.fit, 'crop');
});

test('Cloudflare rejects missing bindings and invalid or oversized images before transformations', async () => {
    const missing = load('src/lib/platform/images.cloudflare.ts', {
        '@opennextjs/cloudflare': { getCloudflareContext: () => ({ env: {} }) },
    });
    const options = { width: 800, height: 800, fit: 'inside', quality: 82 };
    await assert.rejects(missing.processImage(Buffer.from('x'), options), /IMAGES/);
    const h = imageHarness();
    for (const bytes of [Buffer.alloc(0), Buffer.alloc(20 * 1024 * 1024 + 1), Buffer.from('not an image')]) {
        await assert.rejects(h.processImage(bytes, options));
    }
    assert.deepEqual(h.calls, []);
});

test('Cloudflare queries use HTTP; each transaction gets an isolated client that closes once', async () => {
    const events = [];
    const connections = [];
    const waits = [];
    class Client {
        constructor() { connections.push(this); }
        async connect() { events.push('connect'); }
        async query(sql) { events.push(sql); return { rows: [] }; }
        async end() { events.push('end'); }
    }
    const { pool } = load('src/lib/platform/db.cloudflare.ts', {
        '@neondatabase/serverless': {
            neon: () => ({ query: async (text, values, options) => {
                assert.deepEqual(options, { fullResults: true });
                events.push('http'); return { rows: [{ value: values[0] }] };
            } }), Client,
        },
        '@opennextjs/cloudflare': { getCloudflareContext: () => ({ ctx: { waitUntil: (promise) => waits.push(promise) } }) },
    });
    assert.deepEqual((await pool.query('SELECT $1', [42])).rows, [{ value: 42 }]);
    assert.equal(connections.length, 0);
    const first = await pool.connect();
    const second = await pool.connect();
    assert.notEqual(connections[0], connections[1]);
    await first.query('BEGIN'); await first.query('ROLLBACK');
    first.release(); first.release(); second.release();
    await Promise.all(waits);
    assert.equal(events.filter((event) => event === 'end').length, 2);
    assert.equal(waits.length, 2);
});

test('HTTPS contact delivery preserves Reply-To and reports success only after acceptance', async (t) => {
    const original = { ...process.env };
    process.env.CONTACT_EMAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 'test-key';
    process.env.CONTACT_EMAIL_FROM = 'Viktoria <photo@example.com>';
    process.env.CONTACT_EMAIL_TO = 'recipient@example.com';
    delete process.env.SMTP_APP_PASSWORD;
    const requests = [];
    let accepted = true;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        requests.push({ url, options });
        return accepted ? Response.json({ id: 'email-id' }) : Response.json({ error: 'Rejected' }, { status: 403 });
    });
    t.mock.method(console, 'error', () => {});
    const route = load('src/app/api/contact/route.ts', {
        '@/lib/contact-rate-limit': { consumeContactAttempt: async () => 0 },
        nodemailer: { createTransport() { throw new Error('HTTPS must not open SMTP'); } },
    });
    const request = () => new Request('https://photo.example/api/contact', {
        method: 'POST', body: JSON.stringify({ names: 'Visitor', email: 'visitor@example.com', message: 'Hello' }),
    });
    try {
        assert.equal((await route.POST(request())).status, 200);
        const body = JSON.parse(requests[0].options.body);
        assert.equal(body.reply_to, 'visitor@example.com');
        assert.deepEqual(body.to, ['recipient@example.com']);
        assert.ok(body.text.includes('Hello'));
        accepted = false;
        assert.equal((await route.POST(request())).status, 502);
        delete process.env.RESEND_API_KEY;
        assert.equal((await route.POST(request())).status, 503);
        assert.equal(requests.length, 2);
    } finally {
        for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
        Object.assign(process.env, original);
    }
});
