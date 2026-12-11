import type { Metadata } from 'next';
import Form from '@/components/contact-page/form/Form';
import ContactSection from '@/components/contact-page/contact-section/ContactSection';
import Devider from '@/components/shared/devider/Devider';
import { pricingGroups } from '@/lib/pricing-packages';

const packageMessages: Record<string, string> = Object.fromEntries(
    pricingGroups.flatMap(({ bookingLabel, packages }) =>
        packages.map(({ id, title, price }) => [
            id,
            `Hi Viktoria! We would love to inquire about availability for the ${bookingLabel} ${title.toUpperCase()} (${price} €) package.`,
        ]),
    ),
);

export const metadata: Metadata = {
    title: 'Contact & Book a Wedding Photographer',
    description:
        'Get in touch with documentary wedding photographer Viktoria Mokina. Check availability for Dublin, Wexford, Wicklow, Waterford, Kilkenny, Kildare & Meath.',
    alternates: {
        canonical: '/contact',
    },
};

const Contact = async ({
    searchParams,
}: {
    searchParams: Promise<{ package?: string | string[] }>;
}) => {
    const params = await searchParams;
    const selectedPackage =
        typeof params.package === 'string' ? params.package : '';
    const initialMessage = Object.hasOwn(packageMessages, selectedPackage)
        ? packageMessages[selectedPackage]
        : '';
    const dateParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Dublin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const datePart = (type: string) =>
        dateParts.find((part) => part.type === type)?.value;
    const minDate = `${datePart('year')}-${datePart('month')}-${datePart('day')}`;
    return (
        <>
            <ContactSection />
            <Devider />
            <Form
                key={selectedPackage}
                initialMessage={initialMessage}
                minDate={minDate}
            />
        </>
    );
};

export default Contact;
