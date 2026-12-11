'use client';

import { useId, useState } from 'react';
import styles from './faq.module.scss';

type AnswerBlock =
    | { type: 'paragraph'; text: string }
    | { type: 'steps'; items: string[] };

type FaqItem = {
    id: string;
    question: string;
    answer: AnswerBlock[];
};

const faqItems: FaqItem[] = [
    {
        id: 'booking',
        question: 'How can I book a photoshoot?',
        answer: [
            {
                type: 'paragraph',
                text: 'Reach out to me via the contact form on my website, Instagram, WhatsApp, or email.',
            },
            {
                type: 'steps',
                items: [
                    'Tell me about your vision, preferred date, and location.',
                    'Choose the package that suits you best (and if you’re unsure, I’ll gladly help you decide).',
                    'Once I confirm my availability, you can reserve your date with a €50 deposit — this officially secures your date in my calendar.',
                    'Fill out a short form with the details needed for the contract, and we’ll sign our agreement.',
                ],
            },
            {
                type: 'paragraph',
                text: 'Whenever it suits you — either before booking or once your date is confirmed — we can also have a relaxed video call to get to know each other and discuss more details of your day.',
            },
        ],
    },
    {
        id: 'video',
        question: 'Do you also offer video services?',
        answer: [{
            type: 'paragraph',
            text: 'I don’t position myself as a dedicated videographer, as photography is always my priority, but I do offer a short highlight video of up to one minute in a Reels format for €300. It can be delivered vertically or horizontally, whichever works best for you.',
        }],
    },
    {
        id: 'extra-hours',
        question: 'What if I need more hours than included in the package?',
        answer: [{
            type: 'paragraph',
            text: 'If your day runs longer than planned or you’d like extra hours, just let me know. Additional hours are €170 per hour.',
        }],
    },
    {
        id: 'editing',
        question: 'Who selects the photos for editing, and is it possible to receive the original (unedited) images?',
        answer: [{
            type: 'paragraph',
            text: 'I personally choose every photo that goes into your final gallery, as shaping the story through selection and editing is a core part of what I do. I don’t send out unedited photos — raw files aren’t the finished result, and I want every image you receive to feel complete, intentional, and true to my style.',
        }],
    },
    {
        id: 'privacy',
        question: 'Do I need to pay extra for photo privacy?',
        answer: [{
            type: 'paragraph',
            text: 'There is no extra fee for privacy at all. I respect your wishes completely — if you’d like your photos to stay private and not be published anywhere, simply let me know prior to the shoot.',
        }],
    },
    {
        id: 'delivery',
        question: 'How will I receive my photos?',
        answer: [{
            type: 'paragraph',
            text: 'All of your edited photos will be sent to you within the timeframe stated in your package through a private online gallery, making it easy to view and download them in high resolution. You’ll also receive a keepsake wooden box with a branded USB drive loaded with your wedding memories.',
        }],
    },
    {
        id: 'posing',
        question: 'Will you help us with posing?',
        answer: [{
            type: 'paragraph',
            text: 'Please don’t worry about posing at all — I’ll gently guide you through everything whenever needed, keep an eye on little details like your dress or hair, and coordinate group photos with your guests so everything feels effortless. At the same time, if you prefer zero posed shots, I won’t interrupt the flow at all — I’ll simply stay in the background and document genuine, unscripted moments and real emotions as your day unfolds.',
        }],
    },
    {
        id: 'shoot-time',
        question: 'How is Photoshoot Time Calculated?',
        answer: [
            {
                type: 'paragraph',
                text: 'The shoot time begins the moment we start taking photos and includes all breaks, travel, waiting time, and location changes.',
            },
            {
                type: 'paragraph',
                text: 'So if we plan to move between different spots during the shoot, all travel time is included in the total session duration.',
            },
        ],
    },
    {
        id: 'color-adjustments',
        question: 'Can we request specific editing or color adjustments for our photos?',
        answer: [{
            type: 'paragraph',
            text: 'Each gallery is edited in my signature style, so I don’t replicate another photographer’s colors or change my overall editing approach. Keep in mind that exact shades and tones always depend on your location, weather, and natural light, meaning your photos will reflect the unique atmosphere of your day rather than copying a specific portfolio shot. Before the wedding, feel free to share simple preferences — such as fewer black-and-white images or examples from my portfolio you particularly connect with.',
        }],
    },
];

const Faq = () => {
    const [openItem, setOpenItem] = useState<string | null>(null);
    const sectionId = useId();

    return (
        <section className={styles.faq} aria-labelledby={`${sectionId}-title`}>
            <h2 id={`${sectionId}-title`} className={styles.faq__title}>FAQ</h2>

            <ul className={styles.faq__list}>
                {faqItems.map(({ id, question, answer }) => {
                    const isOpen = openItem === id;
                    const questionId = `${sectionId}-${id}-question`;
                    const answerId = `${sectionId}-${id}-answer`;

                    return (
                        <li key={id} className={styles.faq__item}>
                            <h3 className={styles.faq__question}>
                                <button
                                    id={questionId}
                                    type="button"
                                    className={styles.faq__trigger}
                                    aria-expanded={isOpen}
                                    aria-controls={answerId}
                                    onClick={() => setOpenItem(isOpen ? null : id)}
                                >
                                    <span className={styles.faq__questionText}>{question}</span>
                                    <span className={styles.faq__icon} aria-hidden="true" />
                                </button>
                            </h3>

                            <div
                                id={answerId}
                                className={styles.faq__panel}
                                data-open={isOpen}
                                role="region"
                                aria-labelledby={questionId}
                                aria-hidden={!isOpen}
                                inert={!isOpen}
                            >
                                <div className={styles.faq__panelInner}>
                                    <div className={styles.faq__answer}>
                                        {answer.map((block, index) => (
                                            block.type === 'steps' ? (
                                                <ol key={index} className={styles.faq__steps}>
                                                    {block.items.map((step) => <li key={step}>{step}</li>)}
                                                </ol>
                                            ) : <p key={index}>{block.text}</p>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

export default Faq;
