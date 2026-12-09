import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import './contact-cta.scss';

const ContactCta = () => {
    return (
        <section className="contact-cta">
            <span className="contact-cta__eyebrow">Your Story Begins Here</span>
            <h2 className="contact-cta__title">Planning your wedding in Ireland? Let’s talk.</h2>
            <p className="contact-cta__description">Tell me about your celebration, your venue, and your date — I’d love to hear your plans and will get back to you within 24 hours.</p>
            <Link href={'/contact'} className="contact-cta__button">Check your date 
            <ArrowRight
                    size={16}
                    className="contact-cta__button-arrow"
                    aria-hidden="true"
                /></Link>
        </section>
    )
}

export default ContactCta;
