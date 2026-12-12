import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [command, ...args] = process.argv.slice(2);
if (!['build', 'preview', 'deploy', 'upload'].includes(command)) {
    throw new Error('Use build, preview, deploy or upload');
}
// Build-time overrides stay in an ignored file. Runtime secrets are loaded
// separately from .dev.vars in preview and encrypted Worker secrets after deploy.
if (existsSync('.env.cloudflare.local')) process.loadEnvFile('.env.cloudflare.local');
// Git builds have no local dotenv files. These defaults are public website URLs
// and indexing settings only; runtime credentials remain in Worker secrets.
if (existsSync('cloudflare.build.json')) {
    const defaults = JSON.parse(readFileSync('cloudflare.build.json', 'utf8'));
    const allowed = new Set(['SITE_URL', 'R2_PUBLIC_URL', 'NEXT_PUBLIC_R2_PUBLIC_URL', 'SITE_NOINDEX']);
    for (const [key, value] of Object.entries(defaults)) {
        if (!allowed.has(key) || typeof value !== 'string') throw new Error('Invalid public Cloudflare build defaults');
        process.env[key] ??= value;
    }
}
if (command !== 'build') {
    const check = spawnSync(process.execPath, ['scripts/check-cloudflare-bundle.mjs'], { stdio: 'inherit' });
    if (check.status !== 0) process.exit(check.status ?? 1);
}
process.env.DEPLOY_TARGET = 'cloudflare';
const result = spawnSync(process.execPath, [
    'node_modules/@opennextjs/cloudflare/dist/cli/index.js', command, ...args,
], { stdio: 'inherit', env: process.env });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
if (command === 'build') {
    // OpenNext copies .env files into this server module by default. Keep secrets
    // exclusively in Worker runtime bindings, not in the deployable artifact.
    writeFileSync('.open-next/cloudflare/next-env.mjs',
        'export const production = {};\nexport const development = {};\nexport const test = {};\n');
    writeFileSync('.open-next/build-target.json', JSON.stringify({ target: 'cloudflare' }) + '\n');
    writeFileSync('.open-next/assets/.assetsignore', '.DS_Store\n**/.DS_Store\n.env*\n**/.env*\n.dev.vars*\n');
    const check = spawnSync(process.execPath, ['scripts/check-cloudflare-bundle.mjs'], { stdio: 'inherit' });
    process.exit(check.status ?? 1);
}
process.exit(0);
