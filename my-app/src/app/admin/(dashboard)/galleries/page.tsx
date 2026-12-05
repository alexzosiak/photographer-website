import Link from 'next/link';
import { getGalleries } from "@/lib/galleries";
import styles from './page.module.scss';

export const dynamic = "force-dynamic";

export default async function AdminGalleriesPage() {
    const galleries = await getGalleries();

    return (
        <section className={styles.page}>
            <div className={styles.header}>
                <div>
                    <Link href="/admin" className={styles.backLink}>
                        ← Back to dashboard
                    </Link>
                    <h1 className={styles.title}>Your galleries<span>.</span></h1>
                    <p className={styles.subtitle}>
                        Manage covers and photo stories shown on the
                        public gallery.
                    </p>
                </div>

                <Link href="/admin/galleries/new" className={styles.button}>
                    + Create gallery
                </Link>
            </div>

            <div className={styles.collectionLabel}><span>THE COLLECTION</span><span>{galleries.length} galleries</span></div>
            {galleries.length === 0 && <div className={styles.empty}><h2>A new story is waiting.</h2><p>Create your first gallery to start building your collection.</p></div>}
            <ul className={styles.list}>
                {galleries.map((gallery) => (
                    <li key={gallery.id} className={styles.item}>
                        <div className={styles.preview}>
                            {gallery.coverUrl ? (
                                <img
                                    className={styles.cover}
                                    src={gallery.coverUrl}
                                    alt={gallery.title}
                                    width={420}
                                    height={520}
                                    loading="lazy"
                                />
                            ) : (
                                <div className={styles.noCover}>No cover</div>
                            )}
                        </div>

                        <div className={styles.itemContent}>
                            <div>
                                <span className={styles.label}>Album</span>
                                <strong className={styles.itemTitle}>
                                    {gallery.title}
                                </strong>
                                <p className={styles.slug}>/{gallery.slug}</p>
                            </div>

                            <Link
                                href={`/admin/galleries/${gallery.id}`}
                                className={styles.editLink}
                            >
                                Edit gallery ↗
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
           
        </section>
    );
}
