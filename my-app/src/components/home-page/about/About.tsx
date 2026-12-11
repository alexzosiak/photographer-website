import Image from 'next/image';
import Victoria from './Viktoria.webp';
import './about.scss';
const About = () => {
    return (
        <section className="about">
            <div className="about__container">
                <div className="about__image-frame">
                    <Image
                        src={Victoria}
                        alt="Viktoria, wedding and family photographer"
                        className="about__image"
                        quality={75}
                        placeholder="blur"
                        sizes="(max-width: 394px) calc(125vw - 50px), 443px"
                    />
                </div>
                <div className="about__content">
                    <h2 className="about__title">About Your Photographer</h2>
                    <h2 className="about__dics">Hello, I’m Viktoria</h2>
                    <h3 className="about__subtitle">
                        Candid wedding photographer in Ireland
                    </h3>
                    <div className="about__text-container">
                        <p className="about__text">
                            I’m a documentary wedding photographer based in the
                            East of Ireland, capturing relaxed, heartfelt
                            celebrations across Dublin, Wicklow, Wexford,
                            Kildare, Kilkenny, Waterford, and Meath.
                        </p>
                        <p className="about__text">
                            My goal is simple: to let you take a breath, let go
                            of control, and truly enjoy your day. I’ll gently
                            guide you when needed, help fix your dress or hair,
                            and keep group photos effortless — so you can focus
                            on celebrating while I take care of the rest.
                        </p>
                        <p className="about__text">
                            {' '}
                            For me, a great photograph isn’t about stiff poses;
                            it’s about the emotion it brings back — laughter,
                            happy tears, the wind on Ireland’s cliffs, the
                            warmth of a historic castle, and the energy of the
                            dance floor.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default About;
