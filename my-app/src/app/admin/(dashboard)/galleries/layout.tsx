import { requireAdminAuth } from '@/lib/adminAuth';

export default async function AdminGalleriesLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    await requireAdminAuth();

    return <>{children}</>;
}
