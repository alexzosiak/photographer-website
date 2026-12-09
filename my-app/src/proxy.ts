import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyAdminSession } from './lib/admin-session';

export function proxy(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
    const isLoginPage = pathname === '/admin/login';

    if (!isAdminPage) {
        return NextResponse.next();
    }

    const isLoggedIn = isLoginPage || verifyAdminSession(
        request.cookies.get(ADMIN_SESSION_COOKIE)?.value,
    );

    const response = isLoggedIn
        ? NextResponse.next()
        : NextResponse.redirect(new URL('/admin/login', request.url));
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
}

export const config = {
    matcher: ['/admin', '/admin/:path*'],
};
