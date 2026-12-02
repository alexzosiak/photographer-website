import Price from '@/components/price-page/price/Price';
import Faq from '@/components/price-page/faq/Faq';
import SectionDivider from '@/components/shared/devider/Devider';
import PhotographerQuote from '@/components/price-page/photographer-quote/PhotographerQuote';
import styles from './page.module.scss';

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
