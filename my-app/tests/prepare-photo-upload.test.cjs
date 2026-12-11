const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function harness({ width = 6000, height = 4000, sizes = [1_000_000], type = 'image/webp', decodeError = false, nullBlob = false } = {}) {
    const draws = [];
    const encodes = [];
    const revoked = [];
    const canvas = {
        width: 0, height: 0,
        getContext: () => ({ drawImage: (...args) => draws.push(args.slice(1)) }),
        toBlob: (callback, requestedType, quality) => {
            const size = sizes[Math.min(encodes.length, sizes.length - 1)];
            encodes.push({ requestedType, quality });
            callback(nullBlob ? null : new Blob([new Uint8Array(size)], { type }));
        },
    };
    class Image {
        naturalWidth = width;
        naturalHeight = height;
        set src(value) { if (value) queueMicrotask(() => decodeError ? this.onerror() : this.onload()); }
    }
    const { outputText } = ts.transpileModule(fs.readFileSync('src/lib/prepare-photo-upload.ts', 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const exports = {};
    new Function('exports', 'Image', 'document', 'URL', outputText)(exports, Image, { createElement: () => canvas }, {
        createObjectURL: () => 'blob:source', revokeObjectURL: (url) => revoked.push(url),
    });
    return { prepare: exports.preparePhotoUpload, draws, encodes, revoked, canvas };
}

const largeFile = { name: 'camera.jpg', size: 12_000_000 };

test('files within the request budget are sent unchanged without decoding', async () => {
    const h = harness();
    const file = new File(['small'], 'small.jpg', { type: 'image/jpeg' });
    assert.equal(await h.prepare(file), file);
    assert.deepEqual(h.encodes, []);
    assert.deepEqual(h.revoked, []);
});

test('large landscape and portrait photos fit the budget with preserved orientation and proportions', async () => {
    for (const [width, height, expected] of [[6000, 4000, [0, 0, 2600, 1733]], [4000, 6000, [0, 0, 1733, 2600]]]) {
        const h = harness({ width, height });
        const file = await h.prepare(largeFile);
        assert.ok(file.size <= 4_000_000);
        assert.equal(file.type, 'image/webp');
        assert.equal(file.name, 'camera.webp');
        assert.deepEqual(h.draws, [expected]);
        assert.deepEqual(h.revoked, ['blob:source']);
        assert.equal(h.canvas.width, 0);
    }
});

test('quality is reduced before dimensions and oversized output triggers a smaller retry', async () => {
    const h = harness({ sizes: [5_000_000, 4_500_000, 4_100_000, 3_900_000] });
    assert.equal((await h.prepare(largeFile)).size, 3_900_000);
    assert.deepEqual(h.encodes.map(({ quality }) => quality), [0.92, 0.85, 0.78, 0.92]);
    assert.deepEqual(h.draws, [[0, 0, 2600, 1733], [0, 0, 2080, 1387]]);
});

test('compression never enlarges a small but heavy image and supports a PNG encoder fallback', async () => {
    const h = harness({ width: 800, height: 600, type: 'image/png' });
    const file = await h.prepare(largeFile);
    assert.equal(file.name, 'camera.png');
    assert.equal(file.type, 'image/png');
    assert.deepEqual(h.draws, [[0, 0, 800, 600]]);
});

test('empty and oversized source files are rejected before decoding', async () => {
    const h = harness();
    for (const size of [0, 50 * 1024 * 1024 + 1]) {
        await assert.rejects(h.prepare({ name: 'bad.jpg', size }), /up to 50 MB/);
    }
    assert.deepEqual(h.encodes, []);
});

test('decode, pixel-limit and encoding failures provide useful errors and release image resources', async () => {
    for (const [options, message] of [
        [{ decodeError: true }, /Unable to read/],
        [{ width: 20000, height: 20000 }, /100 megapixels/],
        [{ nullBlob: true }, /Unable to prepare/],
        [{ sizes: [4_100_000] }, /still too large/],
    ]) {
        const h = harness(options);
        await assert.rejects(h.prepare(largeFile), message);
        assert.deepEqual(h.revoked, ['blob:source']);
        assert.equal(h.canvas.width, 0);
        assert.ok(h.encodes.length <= 12);
    }
});
