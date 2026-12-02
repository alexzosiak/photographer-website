import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const ADMIN_SESSION_COOKIE = 'admin_session';
export const ADMIN_SESSION_TTL = 8 * 60 * 60;

function sessionKey(): Buffer | null {
    const secret = process.env.ADMIN_SESSION_SECRET;
    const password = process.env.ADMIN_PASSWORD;
    if (!secret || secret.length < 32 || !password?.trim()) return null;
    // Changing either credential invalidates all existing sessions.
    return createHmac('sha256', secret).update(`admin-session-v1:${password}`).digest();
}

export function isAdminAuthConfigured(): boolean {
    return sessionKey() !== null;
}

export function verifyAdminPassword(password: unknown): boolean {
    const expected = process.env.ADMIN_PASSWORD;
    if (!isAdminAuthConfigured() || !expected || typeof password !== 'string' || password.length > 1024) return false;
    const digest = (value: string) => createHash('sha256').update(value).digest();
    return timingSafeEqual(digest(password), digest(expected));
}

export function createAdminSession(now = Date.now()): string {
    const key = sessionKey();
    if (!key) throw new Error('Admin authentication is not configured');
    const issued = Math.floor(now / 1000);
    const payload = `v1.${issued}.${issued + ADMIN_SESSION_TTL}.${randomBytes(16).toString('hex')}`;
    return `${payload}.${createHmac('sha256', key).update(payload).digest('base64url')}`;
}

export function verifyAdminSession(token: string | undefined, now = Date.now()): boolean {
    const key = sessionKey();
    if (!key || !token || token.length > 256) return false;
    const match = /^(v1\.([0-9]{1,12})\.([0-9]{1,12})\.[a-f0-9]{32})\.([A-Za-z0-9_-]{43})$/.exec(token);
    if (!match) return false;
    const issued = Number(match[2]);
    const expires = Number(match[3]);
    const timestamp = Math.floor(now / 1000);
    if (issued > timestamp || expires <= timestamp || expires - issued !== ADMIN_SESSION_TTL) return false;
    const expected = createHmac('sha256', key).update(match[1]).digest('base64url');
    return timingSafeEqual(Buffer.from(match[4]), Buffer.from(expected));
}

export const adminCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
};

export function isSameOriginAdminRequest(request: Request): boolean {
    if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
    const origin = request.headers.get('origin');
    return !origin || origin === new URL(request.url).origin;
}
