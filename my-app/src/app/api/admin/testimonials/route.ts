import { authorizeAdminRequest } from '@/lib/adminAuth';
import { saveTestimonial } from '@/lib/testimonial-mutations';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    const denied = await authorizeAdminRequest(request);
    if (denied) return denied;
    return saveTestimonial(request);
}
