import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, isSameOriginAdminRequest, verifyAdminSession } from './admin-session';

export async function requireAdminAuth() {
  const cookieStore = await cookies();

  const isLoggedIn = verifyAdminSession(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);

  if (!isLoggedIn) {
    redirect("/admin/login");
  }
}

export async function authorizeAdminRequest(request: Request): Promise<Response | null> {
  const cookieStore = await cookies();
  if (!verifyAdminSession(cookieStore.get(ADMIN_SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !isSameOriginAdminRequest(request)) {
    return NextResponse.json({ error: 'This request is not allowed' }, { status: 403 });
  }
  return null;
}
