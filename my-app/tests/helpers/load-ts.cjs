const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, mocks = {}, cache = new Map()) {
    const filename = path.resolve(file);
    if (cache.has(filename)) return cache.get(filename);
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    });
    const mod = { exports: {} };
    cache.set(filename, mod.exports);
    new Function('require', 'module', 'exports', outputText)((name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks, cache);
        if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), `${name}.ts`), mocks, cache);
        return require(name);
    }, mod, mod.exports);
    cache.set(filename, mod.exports);
    return mod.exports;
}
module.exports = { load };
