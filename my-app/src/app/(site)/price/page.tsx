import type { Metadata } from 'next';
import Price from '@/components/price-page/price/Price';
import Faq from '@/components/price-page/faq/Faq';
import SectionDivider from '@/components/shared/devider/Devider';
import PhotographerQuote from '@/components/price-page/photographer-quote/PhotographerQuote';
import styles from './page.module.scss';


export const metadata: Metadata = {
    title: 'Wedding Photography Packages & Prices',
    description:
        'View wedding photography packages and session prices by Viktoria Mokina. Documentary wedding, couple, and family coverage across Dublin, Wexford & Leinster.',
    alternates: {
        canonical: '/price',
    },
};

const PricePage = () => {
    return (
        <>
            <Price/>
            <SectionDivider className={styles.divider}/>
            <PhotographerQuote/>
            <SectionDivider className={styles.divider}/>
            <Faq/>
        </>
    )
}

export default PricePage;
