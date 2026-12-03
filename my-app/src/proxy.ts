import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyAdminSession } from './lib/admin-session';

export function proxy(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
    const isLoginPage = pathname === '/admin/login';

    if (!isAdminPage || isLoginPage) {
        return NextResponse.next();
    }

    const isLoggedIn = verifyAdminSession(
        request.cookies.get(ADMIN_SESSION_COOKIE)?.value,
    );

    if (!isLoggedIn) {
        return NextResponse.redirect(new URL('/admin/login', request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/admin', '/admin/:path*'],
};
