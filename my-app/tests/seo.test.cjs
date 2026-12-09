const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(filename, mocks = {}) {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', outputText)((name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
        return require(name);
    }, mod, mod.exports);
    return mod.exports;
}

test('SEO routes list current public pages and keep admin crawlable for noindex', async () => {
    const original = process.env.SITE_URL;
    process.env.SITE_URL = 'https://photo.example/';
    try {
        let galleries = [{ slug: 'a wedding & celebration' }, { slug: 'історія' }];
        const { default: sitemap } = load('src/app/sitemap.ts', {
            '@/lib/galleries': { getGalleries: async () => galleries },
        });
        const urls = (await sitemap()).map(({ url }) => url);
        assert.deepEqual(urls, [
            'https://photo.example/', 'https://photo.example/price',
            'https://photo.example/contact', 'https://photo.example/portfolio',
            `https://photo.example/portfolio/${encodeURIComponent(galleries[0].slug)}`,
            `https://photo.example/portfolio/${encodeURIComponent(galleries[1].slug)}`,
        ]);
        galleries = [{ slug: 'new-gallery' }];
        assert.deepEqual((await sitemap()).slice(4), [{ url: 'https://photo.example/portfolio/new-gallery' }]);

        const robots = load('src/app/robots.ts').default();
        assert.equal(robots.sitemap, 'https://photo.example/sitemap.xml');
        assert.equal(robots.rules.allow, '/');
        assert.deepEqual(robots.rules.disallow, ['/api/']);

        delete process.env.SITE_URL;
        await assert.rejects(sitemap(), /SITE_URL is required/);
        process.env.SITE_URL = 'ftp://photo.example';
        assert.throws(() => load('src/app/robots.ts').default(), /HTTP or HTTPS/);
    } finally {
        if (original === undefined) delete process.env.SITE_URL;
        else process.env.SITE_URL = original;
    }
});

test('sitemap does not silently omit galleries when the database fails', async () => {
    const { default: sitemap } = load('src/app/sitemap.ts', {
        '@/lib/site-url': { getSiteOrigin: () => 'https://photo.example' },
        '@/lib/galleries': { getGalleries: async () => { throw new Error('Database unavailable'); } },
    });
    await assert.rejects(sitemap(), /Database unavailable/);
});
