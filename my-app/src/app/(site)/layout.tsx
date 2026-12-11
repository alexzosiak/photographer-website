import CloudflareAnalytics from '@/components/analytics/CloudflareAnalytics';
import SiteAnalytics from '@/components/analytics/SiteAnalytics';
import type { Metadata } from 'next';
import AppFooter from '@/components/shared/app-footer/AppFooter';
import AppHeader from '@/components/shared/app-header/AppHeader';

const socialImages = process.env.SITE_URL
    ? [{
          url: '/og-vm.jpg',
          width: 1200,
          height: 630,
          alt: 'VM — Viktoria Mokina Photography',
      }]
    : undefined;

export const metadata: Metadata = {
    title: {
        default: 'Viktoria Mokina Photography',
        template: '%s | Viktoria Mokina',
    },
    description: 'Wedding photography in Ireland.',
    openGraph: {
        type: 'website',
        locale: 'en_IE',
        siteName: 'Wedding Photographer in Ireland | Viktoria Mokina',
        description: 'Sincere, documentary wedding photography across Dublin, Wexford, Wicklow, Waterford, Kilkenny, Kildare & Meath. Viktoria Mokina captures real, unscripted moments.',
        images: socialImages,
    },
    twitter: {
        card: socialImages ? 'summary_large_image' : 'summary',
        images: socialImages,
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <>
            <AppHeader />
            {children}
            <AppFooter />
            {process.env.DEPLOY_TARGET === 'cloudflare'
                ? <CloudflareAnalytics />
                : process.env.VERCEL_ENV === 'production' && <SiteAnalytics />}
        </>
    );
}
