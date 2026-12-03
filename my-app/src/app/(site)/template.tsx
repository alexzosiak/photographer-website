import type { ReactNode } from 'react';
import ScrollToTop from '@/components/scroll/ScrollToTop';
import '../../scss/page-transition.scss';

export default function Template({ children }: { children: ReactNode }) {
    return (
        <>
            <ScrollToTop />
            <main className="page">{children}</main>
        </>
    );
}
