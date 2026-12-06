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

test('contact enquiries include every selected source in the email and reject invalid choices', async () => {
    const previousPassword = process.env.SMTP_APP_PASSWORD;
    process.env.SMTP_APP_PASSWORD = 'test-password';
    const sent = [];
    const { POST } = load('src/app/api/contact/route.ts', {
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
