const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(relative, mocks = {}) {
    const source = fs.readFileSync(path.resolve(relative), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
    });
    const mod = { exports: {} };
    function localRequire(name) {
        if (name === 'server-only') return {};
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.endsWith('.scss')) return {};
        return require(name);
    }
    new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
    return mod.exports;
}

const analytics = load('src/lib/vercel-analytics.ts');
const keys = ['VERCEL_TOKEN', 'VERCEL_PROJECT_ID', 'VERCEL_TEAM_ID'];
const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
beforeEach(() => {
    process.env.VERCEL_TOKEN = 'test-secret-token';
    process.env.VERCEL_PROJECT_ID = 'prj_example';
    delete process.env.VERCEL_TEAM_ID;
});
after(() => {
    for (const key of keys) {
        if (original[key] === undefined) delete process.env[key];
        else process.env[key] = original[key];
    }
});
const now = new Date('2026-12-05T12:03:45Z');
function response(data, status = 200) { return Response.json({ data }, { status }); }
function normal(url) {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith('/count')) return response({ pageviews: 100, visitors: 70 });
    const dimension = parsed.searchParams.get('by');
    if (dimension === 'day') return response([
        { timestamp: '2026-12-04T00:00:00Z', pageviews: 40, visitors: 39 },
        { timestamp: '2026-12-05T00:00:00Z', pageviews: 60, visitors: 45 },
    ]);
    return response([{ [dimension]: dimension === 'country' ? 'IE' : 'Example', pageviews: 100, visitors: 70 }]);
}

test('missing or blank credentials show setup without making API requests', async t => {
    t.mock.method(global, 'fetch', () => { throw new Error('Must not contact Vercel'); });
    process.env.VERCEL_TOKEN = ' ';
    delete process.env.VERCEL_PROJECT_ID;
    const result = await analytics.getVercelAnalytics('7', now);
    assert.deepEqual(result, { status: 'not_configured', missing: ['VERCEL_TOKEN', 'VERCEL_PROJECT_ID'] });
});

test('all reports use the documented Visits API, private auth, production filters and bounded periods', async t => {
    const calls = [];
    process.env.VERCEL_TEAM_ID = 'team_example';
    t.mock.method(global, 'fetch', async (url, options) => { calls.push({url: new URL(url), options}); return normal(url); });
    const result = await analytics.getVercelAnalytics('7', now);
    assert.equal(result.status, 'ready');
    assert.equal(calls.length, 2 + analytics.ANALYTICS_DIMENSIONS.length);
    for (const {url, options} of calls) {
        assert.equal(url.origin, 'https://api.vercel.com');
        assert.match(url.pathname, /^\/v1\/query\/web-analytics\/visits\/(count|aggregate)$/);
        assert.equal(url.searchParams.get('projectId'), 'prj_example');
        assert.equal(url.searchParams.get('teamId'), 'team_example');
        assert.equal(url.searchParams.get('since'), '2026-11-29T00:00:00.000Z');
        assert.equal(url.searchParams.get('until'), url.pathname.endsWith('/count')
            ? '2026-12-06T00:00:00.000Z' : '2026-12-05T12:00:00.000Z');
        if (url.pathname.endsWith('/aggregate')) assert.match(url.searchParams.get('filter'), /environment eq 'production'/);
        assert.match(url.searchParams.get('filter'), /not startswith\(requestPath, '\/admin'\)/);
        assert.match(url.searchParams.get('filter'), /not startswith\(requestPath, '\/api'\)/);
        assert.equal(options.headers.Authorization, 'Bearer test-secret-token');
        assert.equal(options.next.revalidate, 300);
        assert.equal(options.redirect, 'error');
        assert.ok(options.signal instanceof AbortSignal);
        assert.ok(!url.href.includes('test-secret-token'));
    }
    assert.ok(!JSON.stringify(result).includes('test-secret-token'));
    assert.ok(!JSON.stringify(result).includes('team_example'));
});

test('period totals preserve Vercel uniques rather than summing daily visitors; empty days are zero-filled', async t => {
    t.mock.method(global, 'fetch', normal);
    const result = await analytics.getVercelAnalytics('7', now);
    assert.deepEqual(result.totals.data, { pageviews: 100, visitors: 70 });
    assert.equal(result.daily.data.length, 7);
    assert.deepEqual(result.daily.data[0], { date: '2026-11-29', pageviews: 0, visitors: 0 });
    assert.equal(result.daily.data.reduce((sum, day) => sum + day.visitors, 0), 84);
    assert.equal(result.totals.data.visitors, 70);
});

test('today is included when the Counts API floors its until parameter to UTC midnight', async t => {
    const visit = new Date('2026-12-05T10:30:00Z');
    t.mock.method(global, 'fetch', input => {
        const url = new URL(input);
        if (url.pathname.endsWith('/count')) {
            const end = new Date(url.searchParams.get('until'));
            end.setUTCHours(0, 0, 0, 0);
            const included = visit >= new Date(url.searchParams.get('since')) && visit < end;
            return response({ pageviews: included ? 1 : 0, visitors: included ? 1 : 0 });
        }
        if (url.searchParams.get('by') === 'day') return response([
            { timestamp: '2026-12-05T00:00:00Z', pageviews: 1, visitors: 1 },
        ]);
        return response([]);
    });
    for (const period of ['7', '14', '30']) {
        const result = await analytics.getVercelAnalytics(period, now);
        assert.deepEqual(result.totals.data, { pageviews: 1, visitors: 1 });
        assert.equal(result.daily.data.at(-1).pageviews, 1);
    }
});

test('the count window includes the final day when crossing into a new year', async t => {
    const countEnds = [];
    t.mock.method(global, 'fetch', input => {
        const url = new URL(input);
        if (url.pathname.endsWith('/count')) countEnds.push(url.searchParams.get('until'));
        return normal(input);
    });
    await analytics.getVercelAnalytics('7', new Date('2026-12-31T23:59:59Z'));
    assert.deepEqual(countEnds, ['2027-01-01T00:00:00.000Z']);
});

test('personal projects omit teamId, and periods are restricted to the Hobby reporting window', async t => {
    const urls = [];
    t.mock.method(global, 'fetch', url => { urls.push(new URL(url)); return normal(url); });
    for (const [period, expected] of [['14', 14], ['30', 30], ['365', 7], [undefined, 7], [['30'], 7]]) {
        const result = await analytics.getVercelAnalytics(period, now);
        assert.equal(result.days, expected);
        assert.equal(result.daily.data.length, expected);
    }
    assert.ok(urls.every(url => !url.searchParams.has('teamId')));
});

test('zero traffic differs from an unavailable report', async t => {
    t.mock.method(global, 'fetch', url => new URL(url).pathname.endsWith('/count') ? response({ pageviews: 0, visitors: 0 }) : response([]));
    const result = await analytics.getVercelAnalytics('7', now);
    assert.deepEqual(result.totals.data, { pageviews: 0, visitors: 0 });
    assert.equal(result.totals.error, null);
    assert.ok(result.daily.data.every(day => day.pageviews === 0));
    for (const group of Object.values(result.breakdowns)) assert.deepEqual(group.data, []);
});

test('one failed dimension leaves successful reports available', async t => {
    t.mock.method(global, 'fetch', url => new URL(url).searchParams.get('by') === 'country' ? response({}, 403) : normal(url));
    const result = await analytics.getVercelAnalytics('7', now);
    assert.equal(result.totals.data.visitors, 70);
    assert.equal(result.breakdowns.country.data, null);
    assert.match(result.breakdowns.country.error, /permissions/);
    assert.ok(result.breakdowns.deviceType.data.length);
});

test('disabled Web Analytics gives the exact next step rather than a query error', async t => {
    t.mock.method(global, 'fetch', () => Response.json({ error: {
        code: 'web_analytics_not_enabled', message: 'Raw provider message',
    } }, { status: 400 }));
    const result = await analytics.getVercelAnalytics('7', now);
    assert.equal(result.totals.data, null);
    assert.match(result.totals.error, /Analytics → Enable/);
    assert.ok(!JSON.stringify(result).includes('Raw provider message'));
});

test('authentication, rate-limit and network errors are sanitized rather than rendered as zeros', async t => {
    for (const status of [401, 402, 403, 404, 429, 503]) {
        const mock = t.mock.method(global, 'fetch', () => response({ secret: 'Never show this raw message' }, status));
        const result = await analytics.getVercelAnalytics('7', now);
        assert.equal(result.totals.data, null);
        assert.ok(result.totals.error.length);
        assert.ok(!JSON.stringify(result).includes('Never show this raw message'));
        mock.mock.restore();
    }
    t.mock.method(global, 'fetch', () => { throw new Error('Sensitive internal details'); });
    const result = await analytics.getVercelAnalytics('7', now);
    assert.equal(result.totals.data, null);
    assert.match(result.totals.error, /Unable to reach/);
    assert.ok(!JSON.stringify(result).includes('Sensitive internal details'));
});

test('malformed metrics and dates never become misleading successful reports', async t => {
    t.mock.method(global, 'fetch', url => new URL(url).pathname.endsWith('/count')
        ? response({ visitors: 12 })
        : new URL(url).searchParams.get('by') === 'day' ? response([{ timestamp: 'not-a-date', pageviews: 1, visitors: 1 }]) : normal(url));
    const result = await analytics.getVercelAnalytics('7', now);
    assert.equal(result.totals.data, null);
    assert.match(result.totals.error, /unexpected response/);
    assert.equal(result.daily.data, null);
    assert.match(result.daily.error, /unexpected daily report/);
});

test('source reports distinguish direct/unknown from the Others bucket', async t => {
    t.mock.method(global, 'fetch', url => new URL(url).searchParams.get('by') === 'referrerHostname' ? response([
        { referrerHostname: null, pageviews: 30, visitors: 20 },
        { groupId: 'Others', referrerHostname: null, pageviews: 5, visitors: 4 },
    ]) : normal(url));
    const result = await analytics.getVercelAnalytics('7', now);
    assert.deepEqual(result.breakdowns.referrerHostname.data.map(row => row.label), ['Direct / unknown', 'Others']);
});

test('collector excludes admin/API paths and strips query strings without modifying the input', () => {
    const { filterPageview } = load('src/components/analytics/SiteAnalytics.tsx', { '@vercel/analytics/next': {} });
    for (const path of ['/admin', '/admin/analytics', '/api/contact']) assert.equal(filterPageview({ type: 'pageview', url: `https://photo.example${path}` }), null);
    const input = { type: 'pageview', url: 'https://photo.example/portfolio/story?email=private@example.com#photo-1' };
    assert.deepEqual(filterPageview(input), { type: 'pageview', url: 'https://photo.example/portfolio/story' });
    assert.ok(input.url.includes('?email='));
    assert.ok(filterPageview({ type: 'pageview', url: 'https://photo.example/administrator-story' }));
});

test('CSV escaping preserves text and neutralizes spreadsheet formulas', () => {
    const { csvCell } = load('src/app/admin/(dashboard)/analytics/ExportAnalytics.tsx');
    assert.equal(csvCell('A "lovely", day'), '"A ""lovely"", day"');
    assert.equal(csvCell('=HYPERLINK("https://example.com")'), '"\'=HYPERLINK(""https://example.com"")"');
    assert.equal(csvCell('  +SUM(1,2)'), '"\'  +SUM(1,2)"');
    assert.equal(csvCell(25), '"25"');
    assert.equal(csvCell('/portfolio/wedding'), '"/portfolio/wedding"');
});
