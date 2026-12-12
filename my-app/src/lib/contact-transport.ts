// The Vercel/Node implementation is replaced by a native socket adapter on Workers.
export { createTransport as createContactTransport } from 'nodemailer';
