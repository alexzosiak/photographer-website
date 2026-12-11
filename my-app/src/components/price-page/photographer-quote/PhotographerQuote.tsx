import styles from './photographer-quote.module.scss';
const PhotographerQuote = () => {
    return (
        <section className={styles.quote}>
            <blockquote className={styles.text}>
               “Behind every photograph is trust, ease, and genuine connection, so you can be fully present in your day while I take care of the rest.” 
            </blockquote>

            <p className={styles.author}>— Viktoria</p>
        </section>
    );
};

export default PhotographerQuote;
