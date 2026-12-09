import Link from 'next/link';
import './hero.scss';
const Hero = () => {
    return (
        <section className="hero">
            <h1 className="hero__title">Candid wedding photography in Ireland</h1>
            <h2 className="hero__subtitle">Timeless Feelings in Every Frame</h2>
            <h3 className="hero__description">
                Storytelling for couples in Dublin, Wicklow, Wexford, Kildare, Kilkenny, Waterford & Meath
            </h3>

            <div className='hero__button-container'>
                <Link href="/portfolio" className="hero__button-portfolio">
                    View Portfolio
                </Link>
                <Link href="/contact" className="hero__button-contact">
                    Inquire date
                </Link>
            </div>
        </section>
    );
};

export default Hero;
