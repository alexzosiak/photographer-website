import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wwwRedirect } from '../cloudflare/www-redirect.mjs';

test('WWW redirects to HTTPS root while preserving paths and query parameters', () => {
    for (const protocol of ['http', 'https']) {
        for (const path of ['/', '/portfolio', '/portfolio/kate-and-yuriy?utm_source=instagram&photo=2', '/contact?name=%D0%90%D0%BD%D0%BD%D0%B0']) {
            const response = wwwRedirect(new Request(`${protocol}://www.viktoriamokina.com${path}`));
            assert.equal(response.status, 301);
            assert.equal(response.headers.get('Location'), `https://viktoriamokina.com${path}`);
        }
    }
});

test('the canonical domain, staging URLs and unrelated hosts pass through without loops', () => {
    for (const host of ['viktoriamokina.com', 'viktoria-mokina-photography.viktoria-mokina.workers.dev', 'localhost', 'www.viktoriamokina.com.example.org']) {
        assert.equal(wwwRedirect(new Request(`https://${host}/portfolio?photo=1`)), null);
    }
});

test('WWW redirects remove nonstandard ports from the canonical URL', () => {
    const response = wwwRedirect(new Request('https://www.viktoriamokina.com:8443/portfolio?a=1'));
    assert.equal(response.headers.get('Location'), 'https://viktoriamokina.com/portfolio?a=1');
});
