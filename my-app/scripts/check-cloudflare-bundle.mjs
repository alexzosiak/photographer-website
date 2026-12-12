import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = '.open-next/server-functions';
const metas = [];
function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const filename = path.join(directory, entry.name);
        if (entry.isDirectory()) walk(filename);
        else if (entry.name.endsWith('.meta.json')) metas.push(filename);
    }
}
walk(root);
if (!metas.length) throw new Error('Build Cloudflare first: npm run build:cloudflare');
for (const filename of metas) {
    const metadata = JSON.parse(readFileSync(filename, 'utf8'));
    const inputs = Object.keys(metadata.inputs ?? {});
    if (inputs.some((input) => /node_modules\/(sharp|@img\/sharp[^/]*)\//.test(input))) {
        throw new Error('Native sharp modules found in the Cloudflare bundle');
    }
}
const compiledEnv = readFileSync('.open-next/cloudflare/next-env.mjs', 'utf8');
const handler = readFileSync('.open-next/server-functions/default/handler.mjs', 'utf8');
if (/require\s*\(\s*['"]cloudflare:sockets['"]/.test(handler)) {
    throw new Error('Workers sockets must use a native import; CommonJS require is unsupported');
}
if (!/^export const production = \{\};\s+export const development = \{\};\s+export const test = \{\};\s*$/.test(compiledEnv)) {
    throw new Error('Cloudflare artifact contains embedded environment values; rebuild using npm run build:cloudflare');
}
console.log('Cloudflare bundle verified: no native sharp module or embedded environment secrets.');
