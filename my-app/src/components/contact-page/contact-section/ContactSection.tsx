import styles from './contact-section.module.scss';

const ContactSection = () => {
    return (
        <section className={styles.section} aria-labelledby="contact-section-title">
            <div className={styles.container}>
                <header className={styles.header}>
                    <h2 id="contact-section-title" className={styles.title}>
                        Let’s create something beautiful together!
                    </h2>
                    <p className={styles.intro}>
                        Have questions or want to book a shoot? I’d love to hear
                        from you.
                    </p>
                </header>

                <div className={styles.details}>
                    <address className={styles.contacts}>
                        <dl className={styles.contactList}>
                            <div className={styles.item}>
                                <dt className={styles.label}>Instagram:</dt>
                                <dd className={styles.value}>
                                    <a
                                        href="https://www.instagram.com/viktoria.mokina"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.link}
                                    >
                                        @viktoria.mokina
                                    </a>
                                </dd>
                            </div>
                            <div className={styles.item}>
                                <dt className={styles.label}>WhatsApp:</dt>
                                <dd className={styles.value}>
                                    <a
                                        href="https://wa.me/353870027686"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.link}
                                    >
                                        +353 87 002 76 86
                                    </a>
                                </dd>
                            </div>
                            <div className={styles.item}>
                                <dt className={styles.label}>Email:</dt>
                                <dd className={styles.value}>
                                    <a
                                        href="mailto:mokina.viktoria.photo@gmail.com"
                                        className={styles.link}
                                    >
                                        mokina.viktoria.photo@gmail.com
                                    </a>
                                </dd>
                            </div>
                        </dl>
                    </address>
                    <div className={styles.item}>
                        <p className={styles.label}>Location:</p>
                        <p className={styles.value}>
                            Based in the East of Ireland, primarily working
                            across Leinster and the South East — including Dublin,
                            Meath, Kildare, Wicklow, Wexford, and Waterford — and
                            available for weddings all across the Ireland.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default ContactSection;
