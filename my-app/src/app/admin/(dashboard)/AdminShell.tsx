'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, ChartNoAxesCombined, CircleHelp, Images, LayoutGrid, PanelsTopLeft, Plus, Quote, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import LogoutButton from './galleries/LogoutButton';
import styles from './AdminShell.module.scss';

const links = [
    { href: '/admin', label: 'Overview', icon: LayoutGrid },
    { href: '/admin/galleries', label: 'Galleries', icon: Images },
    { href: '/admin/intro', label: 'Home intro', icon: PanelsTopLeft },
    { href: '/admin/testimonials', label: 'Testimonials', icon: Quote },
    { href: '/admin/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
];

export default function AdminShell({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const section = pathname.startsWith('/admin/analytics') ? 'Analytics' : pathname.startsWith('/admin/testimonials') ? 'Testimonials' : pathname.startsWith('/admin/intro') ? 'Home intro' : pathname.startsWith('/admin/galleries') ? 'Galleries' : 'Overview';

    return (
        <div className={styles.shell}>
            <a href="#admin-content" className={styles.skipLink}>Skip to content</a>
            <aside className={styles.sidebar}>
                <Link href="/admin" className={styles.brand} aria-label="Viktoria Mokina studio overview">
                    <span className={styles.monogram}>vm<span>·</span></span>
                    <span className={styles.brandName}>Viktoria Mokina<small>THE STUDIO</small></span>
                </Link>
                <div className={styles.navLabel}>WORKSPACE</div>
                <nav aria-label="Admin navigation" className={styles.navigation}>
                    {links.map(({ href, label, icon: Icon }) => {
                        const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
                        return <Link key={href} href={href} className={styles.navItem} aria-current={active ? 'page' : undefined}>
                            <Icon size={19} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span>
                            {active && <span className={styles.activeDot} />}
                        </Link>;
                    })}
                </nav>
                <Link href="/admin/galleries/new" className={styles.createLink}><Plus size={17} aria-hidden="true" /> Create gallery</Link>
                <div className={styles.sidebarBottom}>
                    <div className={styles.note}><Sparkles size={20} strokeWidth={1.5} aria-hidden="true" /><p>A home for the moments<br />worth keeping.</p></div>
                    <Link href="/" target="_blank" rel="noopener noreferrer" className={styles.websiteLink}>View your website <ArrowUpRight size={17} aria-hidden="true" /></Link>
                    <LogoutButton className={styles.logout} />
                </div>
            </aside>
            <div className={styles.workspace}>
                <header className={styles.topbar}>
                    <div className={styles.breadcrumb}><span>Studio</span><span aria-hidden="true">/</span><strong>{section}</strong></div>
                    <div className={styles.profile}><span className={styles.profileLabel}>Your creative workspace</span><span className={styles.avatar} aria-label="Viktoria Mokina">VM</span></div>
                </header>
                <main id="admin-content" className={styles.content} tabIndex={-1}>{children}</main>
                <footer className={styles.footer}><span>VIKTORIA MOKINA <span aria-hidden="true">/</span> STUDIO</span><span><CircleHelp size={13} aria-hidden="true" /> Made for your photography</span></footer>
            </div>
        </div>
    );
}
