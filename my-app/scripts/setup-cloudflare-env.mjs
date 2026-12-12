import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

if (existsSync('.dev.vars')) {
    console.log('.dev.vars already exists; keep or edit its values for Cloudflare.');
    process.exit(0);
}
const values = {
    ...(existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {}),
    ...(existsSync('.env.cloudflare.local') ? parseEnv(readFileSync('.env.cloudflare.local', 'utf8')) : {}),
};
const keys = [
    'DATABASE_URL', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY', 'R2_SECRET_KEY', 'R2_BUCKET_NAME',
    'R2_PUBLIC_URL', 'NEXT_PUBLIC_R2_PUBLIC_URL', 'ADMIN_PASSWORD', 'ADMIN_SESSION_SECRET',
    'SITE_URL', 'SMTP_USER', 'SMTP_APP_PASSWORD', 'CONTACT_EMAIL_TO', 'RESEND_API_KEY',
    'CONTACT_EMAIL_FROM', 'CLOUDFLARE_WEB_ANALYTICS_TOKEN',
    'CLOUDFLARE_ANALYTICS_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
];
const content = keys.filter((key) => values[key]).map((key) => `${key}=${JSON.stringify(values[key])}`);
content.push(`CONTACT_EMAIL_PROVIDER=${JSON.stringify(values.CONTACT_EMAIL_PROVIDER || 'smtp')}`);
writeFileSync('.dev.vars', content.join('\n') + '\n', { mode: 0o600 });
console.log('Prepared ignored .dev.vars for local Cloudflare preview. Secret values were not printed.');
