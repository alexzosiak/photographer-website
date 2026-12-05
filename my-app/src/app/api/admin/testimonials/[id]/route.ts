import { NextResponse } from 'next/server';
import { authorizeAdminRequest } from '@/lib/adminAuth';
import { deleteTestimonial, saveTestimonial } from '@/lib/testimonial-mutations';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function PATCH(request: Request, { params }: Context) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    const { id } = await params;
    if (!validId(id)) return NextResponse.json({ error: 'Invalid testimonial ID' }, { status: 400 });
    return saveTestimonial(request, id);
}

export async function DELETE(request: Request, { params }: Context) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    const { id } = await params;
    if (!validId(id)) return NextResponse.json({ error: 'Invalid testimonial ID' }, { status: 400 });
    return deleteTestimonial(id);
}
