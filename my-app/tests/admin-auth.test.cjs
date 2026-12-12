const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { NextRequest } = require('next/server');

// Exercise the real TypeScript handlers without a running database or R2 account.
function load(relative, mocks = {}) {
    const filename = path.resolve(relative);
    const source = fs.readFileSync(filename, 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const mod = { exports: {} };
    function localRequire(name) {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
        if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), `${name}.ts`), mocks);
        return require(name);
    }
    new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
    return mod.exports;
}

const original = { password: process.env.ADMIN_PASSWORD, secret: process.env.ADMIN_SESSION_SECRET };
beforeEach(() => {
    process.env.ADMIN_PASSWORD = 'test-only-password-long-enough';
    process.env.ADMIN_SESSION_SECRET = 'test-only-signing-secret-with-at-least-32-characters';
    delete globalThis.adminLoginAttempts;
});
after(() => {
    for (const [key, value] of [['ADMIN_PASSWORD', original.password], ['ADMIN_SESSION_SECRET', original.secret]]) {
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    delete globalThis.adminLoginAttempts;
});
const session = load('src/lib/admin-session.ts');
function authWithCookie(token) {
    return load('src/lib/adminAuth.ts', {
        'next/headers': { cookies: async () => ({ get: (name) => name === session.ADMIN_SESSION_COOKIE && token ? { value: token } : undefined }) },
    });
}
function request(method = 'POST', origin = 'https://photo.example', body) {
    return new Request('https://photo.example/api/action', {
        method, headers: { origin, 'content-type': 'application/json' },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
}

test('sessions are unique, signed, and valid for exactly eight hours', () => {
    const now = 1800000000000;
    const token = session.createAdminSession(now);
    assert.notEqual(token, session.createAdminSession(now));
    assert.equal(session.verifyAdminSession(token, now), true);
    assert.equal(session.verifyAdminSession(token, now + session.ADMIN_SESSION_TTL * 1000 - 1), true);
    assert.equal(session.verifyAdminSession(token, now + session.ADMIN_SESSION_TTL * 1000), false);
    assert.equal(session.verifyAdminSession(token, now - 1000), false);
});

test('rejects legacy, malformed, tampered, and extended sessions', () => {
    const token = session.createAdminSession();
    for (const value of [undefined, '', 'true', 'v1', 'x'.repeat(10000), token + '.extra', token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')]) {
        assert.equal(session.verifyAdminSession(value), false);
    }
    const parts = token.split('.');
    parts[2] = String(Number(parts[2]) + 86400);
    assert.equal(session.verifyAdminSession(parts.join('.')), false);
});

test('password and signing key rotation invalidate existing sessions', () => {
    const token = session.createAdminSession();
    process.env.ADMIN_PASSWORD += '-changed';
    assert.equal(session.verifyAdminSession(token), false);
    const second = session.createAdminSession();
    process.env.ADMIN_SESSION_SECRET += '-changed';
    assert.equal(session.verifyAdminSession(second), false);
});

test('authentication fails closed when credentials are missing or invalid', () => {
    for (const password of [undefined, '', '   ']) {
        if (password === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = password;
        assert.equal(session.isAdminAuthConfigured(), false);
        assert.equal(session.verifyAdminPassword(password), false);
        assert.equal(session.verifyAdminSession('true'), false);
        assert.throws(() => session.createAdminSession());
    }
    process.env.ADMIN_PASSWORD = 'configured-password';
    process.env.ADMIN_SESSION_SECRET = 'too-short';
    assert.equal(session.isAdminAuthConfigured(), false);
});

test('password verification rejects non-string and incorrect inputs', () => {
    assert.equal(session.verifyAdminPassword(process.env.ADMIN_PASSWORD), true);
    for (const input of [undefined, null, {}, [], 0, '', 'wrong', 'x'.repeat(1025)]) {
        assert.equal(session.verifyAdminPassword(input), false);
    }
});

test('API guard requires a valid session and rejects cross-origin mutations', async () => {
    assert.equal((await authWithCookie('true').authorizeAdminRequest(request())).status, 401);
    const auth = authWithCookie(session.createAdminSession());
    assert.equal(await auth.authorizeAdminRequest(request()), null);
    assert.equal((await auth.authorizeAdminRequest(request('PATCH', 'https://attacker.example'))).status, 403);
    assert.equal((await auth.authorizeAdminRequest(request('DELETE', 'null'))).status, 403);
    const crossSite = request();
    crossSite.headers.set('sec-fetch-site', 'cross-site');
    assert.equal((await auth.authorizeAdminRequest(crossSite)).status, 403);
});

const protectedRoutes = [
    ['upload/route.ts', 'POST'], ['galleries/route.ts', 'POST'], ['galleries/[slug]/route.ts', 'DELETE'],
    ['photos/[id]/route.ts', 'DELETE'], ['photos/[id]/route.ts', 'PATCH'], ['photos/reorder/route.ts', 'PATCH'],
    ['admin/galleries/[id]/route.ts', 'GET'], ['admin/galleries/[id]/route.ts', 'PATCH'],
    ['admin/galleries/reorder/route.ts', 'PATCH'],
    ['admin/testimonials/route.ts', 'POST'], ['admin/testimonials/[id]/route.ts', 'PATCH'], ['admin/testimonials/[id]/route.ts', 'DELETE'],
    ['admin/intro/route.ts', 'POST'], ['admin/intro/route.ts', 'PATCH'], ['admin/intro/[id]/route.ts', 'DELETE'],
    ['admin/galleries/[id]/route.ts', 'DELETE'], ['test-r2/route.ts', 'GET'],
];
for (const [file, method] of protectedRoutes) {
    test(`${method} /api/${file.replace('/route.ts', '')} denies access before reading data or changing files`, async () => {
        let effects = 0;
        const forbidden = () => { effects++; throw new Error('Must not reach storage'); };
        const mocks = {
            '@/lib/db': { pool: { query: forbidden } }, '@/lib/r2': { r2: { send: forbidden } },
            '@/lib/galleries': { getGalleryById: forbidden, getGalleryBySlug: forbidden, getGalleries: forbidden },
            '@/lib/photo-variants': { createPhotoVariants: forbidden, getPhotoVariantKeys: forbidden },
        };
        for (const token of [undefined, 'true', session.createAdminSession(Date.now() - 86400000)]) {
            const route = load(`src/app/api/${file}`, { ...mocks, '@/lib/adminAuth': authWithCookie(token) });
            const response = await route[method](request(method), { params: Promise.resolve({ id: '1', slug: 'test' }) });
            assert.equal(response.status, 401);
        }
        if (method !== 'GET') {
            const route = load(`src/app/api/${file}`, { ...mocks, '@/lib/adminAuth': authWithCookie(session.createAdminSession()) });
            const response = await route[method](request(method, 'https://attacker.example'), { params: Promise.resolve({ id: '1', slug: 'test' }) });
            assert.equal(response.status, 403);
        }
        assert.equal(effects, 0);
    });
}

test('login issues a signed HttpOnly SameSite cookie and clears the old cookie', async () => {
    const login = load('src/app/api/login/route.ts');
    const response = await login.POST(request('POST', undefined, { password: process.env.ADMIN_PASSWORD }));
    assert.equal(response.status, 200);
    const cookie = response.cookies.get(session.ADMIN_SESSION_COOKIE);
    assert.equal(session.verifyAdminSession(cookie.value), true);
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.sameSite, 'strict');
    assert.equal(cookie.maxAge, session.ADMIN_SESSION_TTL);
    assert.equal(response.cookies.get('admin_auth').maxAge, 0);
});

test('login rejects invalid passwords, malformed bodies, and cross-origin requests', async () => {
    const login = load('src/app/api/login/route.ts');
    assert.equal((await login.POST(request('POST', undefined, {}))).status, 401);
    assert.equal((await login.POST(request('POST', undefined, { password: 'wrong' }))).status, 401);
    assert.equal((await login.POST(request('POST', 'https://attacker.example', { password: process.env.ADMIN_PASSWORD }))).status, 403);
    assert.equal((await login.POST(new Request('https://photo.example/api/login', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{invalid',
    }))).status, 400);
    delete process.env.ADMIN_PASSWORD;
    assert.equal((await login.POST(request('POST', undefined, {}))).status, 503);
});

test('login throttle returns 429 and recovers after its window', async () => {
    const limiter = load('src/lib/admin-login-limit.ts');
    const now = Date.now();
    for (let count = 0; count < 20; count++) assert.equal(limiter.consumeAdminLoginAttempt(now), 0);
    assert.equal(limiter.consumeAdminLoginAttempt(now), 300);
    const login = load('src/app/api/login/route.ts');
    const response = await login.POST(request('POST', undefined, { password: 'wrong' }));
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get('retry-after')) > 0);
    assert.equal(limiter.consumeAdminLoginAttempt(now + 300000), 0);
});

test('logout clears both cookies and rejects cross-origin logout', async () => {
    const logout = load('src/app/api/admin/logout/route.ts');
    const response = await logout.POST(request());
    assert.equal(response.cookies.get(session.ADMIN_SESSION_COOKIE).maxAge, 0);
    assert.equal(response.cookies.get('admin_auth').maxAge, 0);
    assert.equal((await logout.POST(request('POST', 'https://attacker.example'))).status, 403);
});

test('proxy blocks forged sessions and lets signed sessions through', () => {
    const { proxy } = load('src/proxy.ts');
    const forged = new NextRequest('https://photo.example/admin/galleries', { headers: { cookie: 'admin_auth=true; admin_session=true' } });
    assert.equal(proxy(forged).status, 307);
    assert.equal(new URL(proxy(forged).headers.get('location')).pathname, '/admin/login');
    const valid = new NextRequest('https://photo.example/admin', { headers: { cookie: `admin_session=${session.createAdminSession()}` } });
    assert.equal(proxy(valid).status, 200);
    assert.equal(proxy(new NextRequest('https://photo.example/admin/login')).status, 200);
});

test('all admin responses exclude indexing, including login and redirects', () => {
    const { proxy } = load('src/proxy.ts');
    for (const pathname of ['/admin', '/admin/login', '/admin/galleries']) {
        const anonymous = proxy(new NextRequest(`https://photo.example${pathname}`));
        assert.equal(anonymous.headers.get('x-robots-tag'), 'noindex, nofollow');
        const authenticated = proxy(new NextRequest(`https://photo.example${pathname}`, {
            headers: { cookie: `admin_session=${session.createAdminSession()}` },
        }));
        assert.equal(authenticated.headers.get('x-robots-tag'), 'noindex, nofollow');
    }
    assert.equal(proxy(new NextRequest('https://photo.example/portfolio')).headers.get('x-robots-tag'), null);
});
