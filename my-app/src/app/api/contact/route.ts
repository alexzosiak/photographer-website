import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { contactSources } from '@/lib/contact-sources';
import { consumeContactAttempt } from '@/lib/contact-rate-limit';

export const runtime = 'nodejs';

const defaultRecipient = 'mokina.viktoria.photo@gmail.com';
const limits = {
    names: 160,
    email: 254,
    date: 10,
    phone: 50,
    location: 200,
    message: 5000,
    instagram: 100,
    source: 100,
};
const unavailable =
    'Your message could not be sent. Please try again later or contact me on Instagram.';

export async function POST(request: Request) {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) {
        return NextResponse.json(
            { error: 'This request is not allowed.' },
            { status: 403 },
        );
    }

    if (Number(request.headers.get('content-length')) > 24000) {
        return NextResponse.json(
            { error: 'Your message is too long.' },
            { status: 413 },
        );
    }

    let body: unknown;
    try {
        const raw = await request.text();
        if (Buffer.byteLength(raw, 'utf8') > 24000) {
            return NextResponse.json(
                { error: 'Your message is too long.' },
                { status: 413 },
            );
        }
        body = JSON.parse(raw);
    } catch {
        return NextResponse.json(
            { error: 'Please check your form and try again.' },
            { status: 400 },
        );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return NextResponse.json(
            { error: 'Please check your form and try again.' },
            { status: 400 },
        );
    }

    const submitted = body as Record<string, unknown>;
    if (submitted.website) {
        return NextResponse.json(
            { error: 'This request is not allowed.' },
            { status: 400 },
        );
    }

    const values = {} as Record<keyof typeof limits, string>;
    const errors: Partial<Record<keyof typeof limits, string>> = {};
    for (const field of Object.keys(limits) as (keyof typeof limits)[]) {
        const value = submitted[field] ?? '';
        if (typeof value !== 'string' || value.length > limits[field]) {
            errors[field] =
                'Please enter a valid value within the field limit.';
            values[field] = '';
        } else {
            values[field] = value.trim();
        }
    }

    if (!values.names || /[\r\n]/.test(values.names))
        errors.names = 'Please enter your name(s).';
    if (!/^[^\s@<>]+@[^\s@<>]+$/.test(values.email))
        errors.email = 'Please enter a valid email address.';
    if (values.source && !contactSources.some((source) => source === values.source))
        errors.source = 'Please select one of the available options.';
    if (values.date) {
        const parsed = new Date(values.date + 'T00:00:00Z');
        const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Dublin',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(new Date());
        const part = (type: string) =>
            today.find((item) => item.type === type)?.value;
        const minimum = `${part('year')}-${part('month')}-${part('day')}`;
        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(values.date) ||
            Number.isNaN(parsed.getTime()) ||
            parsed.toISOString().slice(0, 10) !== values.date ||
            values.date < minimum
        ) {
            errors.date = 'Please choose today or a future date.';
        }
    }

    if (Object.keys(errors).length) {
        return NextResponse.json(
            { error: 'Please check the highlighted fields.', errors },
            { status: 400 },
        );
    }

    const recipient = process.env.CONTACT_EMAIL_TO?.trim() || defaultRecipient;
    const user = process.env.SMTP_USER?.trim() || defaultRecipient;
    const password = process.env.SMTP_APP_PASSWORD?.replace(/\s/g, '');
    const provider = process.env.CONTACT_EMAIL_PROVIDER || (process.env.DEPLOY_TARGET === 'cloudflare' ? 'resend' : 'smtp');
    if (!['smtp', 'resend'].includes(provider)) return NextResponse.json({ error: unavailable }, { status: 503 });
    if (provider === 'resend' && (!process.env.RESEND_API_KEY || !process.env.CONTACT_EMAIL_FROM)) {
        console.error('Contact email is not configured for HTTPS delivery.');
        return NextResponse.json({ error: unavailable }, { status: 503 });
    }
    if (provider === 'smtp' && !password) {
        console.error('Contact email is not configured: SMTP_APP_PASSWORD is missing.');
        return NextResponse.json({ error: unavailable }, { status: 503 });
    }

    const mail = {
        from: { name: 'Viktoria Mokina Photography', address: user },
        to: recipient,
        replyTo: { name: values.names, address: values.email },
        subject: `New photography enquiry — ${values.names}`,
        text: [
            'New enquiry from your website',
            '',
            `Name(s): ${values.names}`,
            `Email: ${values.email}`,
            `Date: ${values.date || 'Not specified'}`,
            `Phone: ${values.phone || 'Not specified'}`,
            `Location: ${values.location || 'Not specified'}`,
            `Media: ${values.instagram || 'Not specified'}`,
            `Source (How did you find me?): ${values.source || 'Not specified'}`,
            '',
            'Message:',
            values.message || 'Not specified',
        ].join('\n'),
    };

    try {
        const retryAfter = await consumeContactAttempt(values.email);
        if (retryAfter) {
            return NextResponse.json({ error: 'Too many enquiries. Please try again later or contact me on Instagram.' }, {
                status: 429,
                headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' },
            });
        }
    } catch {
        console.error('Contact rate limiter is unavailable.');
        return NextResponse.json({ error: unavailable }, { status: 503 });
    }

    if (provider === 'resend') {
        try {
            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    from: process.env.CONTACT_EMAIL_FROM,
                    to: [recipient],
                    reply_to: values.email,
                    subject: mail.subject,
                    text: mail.text,
                }),
                signal: AbortSignal.timeout(20000),
            });
            const result = response.ok ? await response.json() : null;
            if (!response.ok || typeof result?.id !== 'string' || !result.id) {
                console.error('Contact HTTPS email delivery was not accepted.');
                return NextResponse.json({ error: unavailable }, { status: 502 });
            }
            return NextResponse.json({ success: true });
        } catch {
            console.error('Contact HTTPS email delivery failed.');
            return NextResponse.json({ error: unavailable }, { status: 502 });
        }
    }

    const transport = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass: password },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
        disableFileAccess: true,
        disableUrlAccess: true,
    });

    try {
        const result = await transport.sendMail(mail);
        if (!result.accepted.length) {
            console.error('Contact email was not accepted by the mail server.');
            return NextResponse.json({ error: unavailable }, { status: 502 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        // Log diagnostic codes only; SMTP errors can contain private enquiry data.
        const failure = error && typeof error === 'object' ? error as Record<string, unknown> : {};
        console.error('Contact email delivery failed:', {
            code: typeof failure.code === 'string' && /^[A-Z_]{1,40}$/.test(failure.code) ? failure.code : 'UNKNOWN',
            responseCode: typeof failure.responseCode === 'number' ? failure.responseCode : undefined,
        });
        return NextResponse.json({ error: unavailable }, { status: 502 });
    } finally {
        transport.close();
    }
}
