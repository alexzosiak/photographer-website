import { getTestimonials } from '@/lib/testimonials';
import TestimonialsSlider from './TestimonialsSlider';

export default async function Testimonials() {
    const testimonials = await getTestimonials();
    if (testimonials.length === 0) return null;
    const publicUrl =
        process.env.R2_PUBLIC_URL ||
        process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
        '';
    return (
        <TestimonialsSlider testimonials={testimonials} publicUrl={publicUrl} />
    );
}
