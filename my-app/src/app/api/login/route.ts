import { NextResponse } from 'next/server';
import {
    ADMIN_SESSION_COOKIE, ADMIN_SESSION_TTL, adminCookieOptions,
    createAdminSession, isAdminAuthConfigured, isSameOriginAdminRequest, verifyAdminPassword,
} from '@/lib/admin-session';
import { consumeAdminLoginAttempt } from '@/lib/admin-login-limit';

export async function POST(request: Request) {
    if (!isSameOriginAdminRequest(request)) {
        return NextResponse.json({ error: 'This request is not allowed' }, { status: 403 });
    }
    if (!isAdminAuthConfigured()) {
        return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 });
    }
    let retryAfter;
    try {
        retryAfter = await consumeAdminLoginAttempt();
    } catch {
        return NextResponse.json({ error: 'Login is temporarily unavailable. Please try again later.' }, { status: 503 });
    }
    if (retryAfter) {
        return NextResponse.json({ error: 'Too many login attempts. Please try again later.' }, {
            status: 429, headers: { 'Retry-After': String(retryAfter) },
        });
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return NextResponse.json({ error: 'Expected JSON' }, { status: 415 });
    }
    if (Number(request.headers.get('content-length')) > 4096) {
        return NextResponse.json({ error: 'Request is too large' }, { status: 413 });
    }
    let password: unknown;
    try {
        const raw = await request.text();
        if (Buffer.byteLength(raw) > 4096) return NextResponse.json({ error: 'Request is too large' }, { status: 413 });
        const body: unknown = JSON.parse(raw);
        password = body && typeof body === 'object' && !Array.isArray(body)
            ? (body as Record<string, unknown>).password : undefined;
    } catch {
        return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }
    if (!verifyAdminPassword(password)) {
        return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
    }
    const response = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(ADMIN_SESSION_COOKIE, createAdminSession(), { ...adminCookieOptions, maxAge: ADMIN_SESSION_TTL });
    response.cookies.set('admin_auth', '', { ...adminCookieOptions, maxAge: 0 });
    return response;
}
