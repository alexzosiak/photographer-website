import Link from 'next/link';
import { getGalleries } from "@/lib/galleries";
import styles from './page.module.scss';
import SortableGalleries from './SortableGalleries';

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

            <SortableGalleries key={galleries.map(gallery => gallery.id).join(',')} galleries={galleries} />
           
        </section>
    );
}
