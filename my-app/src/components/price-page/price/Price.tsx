import Image from 'next/image';
import Link from 'next/link';
import { pricingGroups } from '@/lib/pricing-packages';
import styles from './price.module.scss';

const Price = () => (
    <>
        {pricingGroups.map(({ id, title, bookingLabel, packages }, index) => {
            const Heading = index === 0 ? 'h1' : 'h2';
            const PackageHeading = index === 0 ? 'h2' : 'h3';

            return (
                <section key={id} className={styles.price} aria-labelledby={`${id}-pricing-title`}>
                    <Heading id={`${id}-pricing-title`} className={styles.price__title}>
                        {title}
                    </Heading>
                    <div className={styles.price__container} data-category={id}>
                        <ul className={styles.price__packages}>
                            {packages.map(({ id: packageId, title: packageTitle, img, description, price }) => (
                                <li key={packageId} className={styles.price__card}>
                                    <Image
                                        className={styles.price__image}
                                        src={img}
                                        loading="eager"
                                        width={1280}
                                        height={853}
                                        alt={`${bookingLabel} ${packageTitle}`}
                                        sizes="(max-width: 480px) calc(100vw - 78px), (max-width: 640px) 402px, 292px"
                                    />
                                    <PackageHeading className={styles.price__packageTitle}>{packageTitle}</PackageHeading>
                                    <ul className={styles.price__features}>
                                        {description.map((feature) => <li key={feature}>{feature}</li>)}
                                    </ul>
                                    <div className={styles.price__footer}>
                                        <p className={styles.price__amount}>{price} €</p>
                                        <Link
                                            className={styles.price__bookButton}
                                            href={`/contact?package=${packageId}#contact-form`}
                                            aria-label={`Book the ${packageTitle} ${bookingLabel} package`}
                                        >
                                            Book date
                                        </Link>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            );
        })}
    </>
);

export default Price;
