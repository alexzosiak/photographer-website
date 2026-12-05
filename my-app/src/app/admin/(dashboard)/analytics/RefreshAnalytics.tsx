'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import styles from './page.module.scss';

export default function RefreshAnalytics() {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    return <button type="button" className={styles.secondaryButton} disabled={pending} onClick={() => startTransition(() => router.refresh())}>
        <RefreshCw size={14} aria-hidden="true" />{pending ? 'Refreshing…' : 'Refresh'}
    </button>;
}
