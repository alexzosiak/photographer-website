import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Images, Camera, PanelsTopLeft, Plus } from 'lucide-react';
import { getGalleries } from '@/lib/galleries';
import { getIntroPhotos } from '@/lib/intro';
import { pool } from '@/lib/db';
import styles from './page.module.scss';

export const dynamic = 'force-dynamic';

export default async function Admin() {
    const [galleries, intro, photoCount] = await Promise.all([
        getGalleries(), getIntroPhotos(), pool.query('SELECT count(*)::integer AS total FROM photos'),
    ]);
    const publicUrl = (process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '').replace(/\/$/, '');
    const stats = [
        { label: 'Photo galleries', value: galleries.length, hint: 'Stories in your portfolio', href: '/admin/galleries', icon: Images },
        { label: 'Gallery photos', value: photoCount.rows[0].total, hint: 'Moments worth keeping', href: '/admin/galleries', icon: Camera },
        { label: 'Intro collection', value: `${intro.length.toString().padStart(2, '0')} / 12`, hint: 'A first impression, curated by you', href: '/admin/intro', icon: PanelsTopLeft },
    ];

    return (
        <section className={styles.admin}>
            <div className={styles.heading}>
                <div><p className={styles.eyebrow}>YOUR STUDIO, AT A GLANCE</p><h1>Welcome back, Viktoria<span>.</span></h1></div>
                <Link href="/admin/galleries/new" className={styles.primaryButton}><Plus size={16} aria-hidden="true" /> New gallery</Link>
            </div>
            <div className={styles.hero}>
                <div className={styles.heroCopy}>
                    <span className={styles.heroLabel}><span /> A LITTLE ROOM FOR CREATIVITY</span>
                    <h2>Beautiful moments.<br /><em>Thoughtfully curated.</em></h2>
                    <p>Your stories, your perspective. Give your favourite<br className={styles.desktopBreak} /> photographs a place to shine.</p>
                    <Link href="/admin/galleries">Make room for your next story <ArrowRight size={17} aria-hidden="true" /></Link>
                </div>
                <div className={styles.heroArtwork} aria-hidden="true">
                    <span className={styles.orbit} />
                    {intro.length > 0 ? intro.slice(0, 3).map((photo, index) => (
                        <div className={styles.print} key={photo.id} data-position={index}>
                            <img src={`${publicUrl}/${photo.image_key}`} alt="" width={photo.width} height={photo.height} />
                            <span>THE ART OF REMEMBERING</span>
                        </div>
                    )) : <span className={styles.artMonogram}>vm.</span>}
                    <span className={styles.artCaption}>a collection of little things</span>
                </div>
            </div>
            <div className={styles.stats}>
                {stats.map(({ label, value, hint, href, icon: Icon }) => (
                    <Link href={href} className={styles.stat} key={label}>
                        <div className={styles.statTop}><span>{label}</span><Icon size={18} strokeWidth={1.5} aria-hidden="true" /></div>
                        <strong>{value}</strong><div className={styles.statBottom}><span>{hint}</span><ArrowUpRight size={16} aria-hidden="true" /></div>
                    </Link>
                ))}
            </div>
            <div className={styles.collections}>
                <div className={styles.recent}>
                    <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>THE PORTFOLIO</p><h2>Your latest stories</h2></div><Link href="/admin/galleries">View all <ArrowRight size={15} aria-hidden="true" /></Link></div>
                    {galleries.length > 0 ? <div className={styles.galleryList}>
                        {galleries.slice(0, 3).map((gallery, index) => (
                            <Link href={`/admin/galleries/${gallery.id}`} key={gallery.id} className={styles.gallery}>
                                <div className={styles.galleryImage}>{gallery.coverUrl ? <img src={gallery.coverUrl} alt="" width={400} height={500} loading="lazy" /> : <Images size={30} strokeWidth={1} aria-hidden="true" />}</div>
                                <div className={styles.galleryInfo}><span>STORY {(index + 1).toString().padStart(2, '0')}</span><h3>{gallery.title}</h3><span className={styles.edit}>Edit gallery <ArrowUpRight size={14} aria-hidden="true" /></span></div>
                            </Link>
                        ))}
                    </div> : <div className={styles.empty}><Images size={28} strokeWidth={1} aria-hidden="true" /><h3>Your next story starts here.</h3><Link href="/admin/galleries/new">Create your first gallery <ArrowRight size={15} aria-hidden="true" /></Link></div>}
                </div>
                <Link href="/admin/intro" className={styles.introCard}>
                    <div className={styles.introTop}><span>THE FIRST IMPRESSION</span><ArrowUpRight size={20} aria-hidden="true" /></div>
                    <div className={styles.miniGrid} aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index}>{intro[index] && <img src={`${publicUrl}/${intro[index].image_key}`} alt="" width={100} height={130} loading="lazy" />}</div>)}</div>
                    <h2>A lovely hello.</h2><p>Curate the photographs that welcome<br />people into your world.</p>
                    <div className={styles.introBottom}><span>Edit home intro</span><ArrowDownRight size={22} strokeWidth={1.5} aria-hidden="true" /></div>
                </Link>
            </div>
        </section>
    );
}
