import AdminShell from './AdminShell';
import type { Metadata } from 'next';
import { requireAdminAuth } from '@/lib/adminAuth';

export const metadata: Metadata = {
    title: { default: 'Studio | Viktoria Mokina', template: '%s | Studio' },
    robots: { index: false, follow: false },
    description: 'Viktoria Mokina photography studio workspace',
};

export default async function AdminLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    await requireAdminAuth();
    return <AdminShell>{children}</AdminShell>;
}
