import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { getIntroPhotos } from '@/lib/intro';
import './intro.scss';

const Intro = async () => {
    const photos = await getIntroPhotos();
    const publicUrl = (process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '').replace(/\/$/, '');
    const imageSizes = `
        (min-width: 1088px) 250px,
        (min-width: 1024px) calc((100vw - 88px) / 4),
        (min-width: 641px) calc((100vw - 72px) / 3),
        calc((100vw - 52px) / 2)
    `;

    return (
        <section className="intro">
            <h2 className="intro__title">
                Real Connection. True Emotion. Completely You.
            </h2>
            <p className="intro__description">
                Your wedding in Ireland isn't a photoshoot — it's a celebration. Through relaxed, documentary wedding photography, I capture every joyful, unscripted moment naturally as your day unfolds.
            </p>

            <ul className="intro__list">
                {photos.map((photo) => (
                    <li key={photo.id} className="intro__list-item">
                        <Image
                            src={`${publicUrl}/${photo.image_key}`}
                            alt={photo.alt}
                            fill
                            sizes={imageSizes}
                            className="intro__image"
                            data-landscape={photo.width > photo.height || undefined}
                        />
                    </li>
                ))}
            </ul>

            <Link href={'/portfolio'} className="intro__button">
                Explore Full Gallery
                <ArrowRight
                    size={16}
                    className="intro__button-arrow"
                    aria-hidden="true"
                />
            </Link>
        </section>
    );
};

export default Intro;
