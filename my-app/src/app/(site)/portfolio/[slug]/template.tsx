'use client';

import { useLayoutEffect, type ReactNode } from 'react';

export default function AlbumTemplate({ children }: { children: ReactNode }) {
    useLayoutEffect(() => {
        // Each album opens at its title, regardless of the previous page's scroll.
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }, []);

    return <>{children}</>;
}
