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

test('contact responses retain field errors and explain non-JSON server failures', async () => {
    const { readContactResponse } = load('src/lib/contact-response.ts');
    assert.deepEqual(await readContactResponse(Response.json({ success: true })), { success: true });
    const invalid = { error: 'Check the fields', errors: { email: 'Invalid email' } };
    assert.deepEqual(await readContactResponse(Response.json(invalid, { status: 400 })), invalid);
    for (const [body, status] of [['<!DOCTYPE html>', 500], ['Forbidden', 403], ['Bad Gateway', 502]]) {
        await assert.rejects(readContactResponse(new Response(body, { status })), new RegExp(`HTTP ${status}`));
    }
    for (const invalid of [null, [], { error: {} }, { errors: 'wrong' }]) {
        await assert.rejects(readContactResponse(Response.json(invalid)), /could not be sent/);
    }
});

test('SMTP failures log diagnostic codes without visitor details or credentials', async () => {
    const password = process.env.SMTP_APP_PASSWORD;
    const previousError = console.error;
    const logs = [];
    let closed = false;
    process.env.SMTP_APP_PASSWORD = 'private-test-password';
    console.error = (...args) => logs.push(args);
    const { POST } = load('src/app/api/contact/route.ts', {
        '@/lib/contact-rate-limit': { consumeContactAttempt: async () => 0 },
        nodemailer: {
            createTransport: () => ({
                sendMail: async () => { throw Object.assign(new Error('Private visitor details'), {
                    code: 'EAUTH', responseCode: 535, response: 'private-test-password',
                }); },
                close: () => { closed = true; },
            }),
        },
    });
    try {
        const response = await POST(new Request('https://photo.example/api/contact', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ names: 'Private visitor', email: 'private@example.com' }),
        }));
        assert.equal(response.status, 502);
        assert.deepEqual(logs, [['Contact email delivery failed:', { code: 'EAUTH', responseCode: 535 }]]);
        assert.equal(closed, true);
        delete process.env.SMTP_APP_PASSWORD;
        const missingConfig = await POST(new Request('https://photo.example/api/contact', {
            method: 'POST', body: JSON.stringify({ names: 'Visitor', email: 'visitor@example.com' }),
        }));
        assert.equal(missingConfig.status, 503);
        assert.match(logs.at(-1)[0], /SMTP_APP_PASSWORD is missing/);
    } finally {
        console.error = previousError;
        if (password === undefined) delete process.env.SMTP_APP_PASSWORD;
        else process.env.SMTP_APP_PASSWORD = password;
    }
});

test('contact enquiries include every selected source in the email and reject invalid choices', async () => {
    const previousPassword = process.env.SMTP_APP_PASSWORD;
    process.env.SMTP_APP_PASSWORD = 'test-password';
    const sent = [];
    const { POST } = load('src/app/api/contact/route.ts', {
        '@/lib/contact-rate-limit': { consumeContactAttempt: async () => 0 },
        nodemailer: {
            createTransport: () => ({
                sendMail: async (mail) => {
                    sent.push(mail);
                    return { accepted: ['recipient@example.com'] };
                },
                close() {},
            }),
        },
    });
    const { contactSources } = load('src/lib/contact-sources.ts');
    function submit(source) {
        return POST(new Request('https://photo.example/api/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', origin: 'https://photo.example' },
            body: JSON.stringify({ names: 'Test visitor', email: 'visitor@example.com', source }),
        }));
    }

    try {
        for (const source of contactSources) {
            assert.equal((await submit(source)).status, 200);
            assert.ok(sent.at(-1).text.includes(`Source (How did you find me?): ${source}`));
        }
        for (const source of [undefined, '']) {
            assert.equal((await submit(source)).status, 200);
            assert.ok(sent.at(-1).text.includes('Source (How did you find me?): Not specified'));
        }
        const sentCount = sent.length;
        for (const source of ['Unknown source', ['Instagram'], 'x'.repeat(101)]) {
            const response = await submit(source);
            assert.equal(response.status, 400);
            assert.ok((await response.json()).errors.source);
        }
        assert.equal(sent.length, sentCount, 'invalid sources must not send email');
    } finally {
        if (previousPassword === undefined) delete process.env.SMTP_APP_PASSWORD;
        else process.env.SMTP_APP_PASSWORD = previousPassword;
    }
});
