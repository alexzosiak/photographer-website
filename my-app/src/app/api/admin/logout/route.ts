import { NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, adminCookieOptions, isSameOriginAdminRequest } from '@/lib/admin-session';

export async function POST(request: Request) {
    if (!isSameOriginAdminRequest(request)) {
        return NextResponse.json({ error: 'This request is not allowed' }, { status: 403 });
    }
    const response = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(ADMIN_SESSION_COOKIE, '', { ...adminCookieOptions, maxAge: 0 });
    response.cookies.set('admin_auth', '', { ...adminCookieOptions, maxAge: 0 });
    return response;
}
