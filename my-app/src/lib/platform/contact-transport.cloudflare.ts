import { Duplex } from 'node:stream';
import type { Socket as NodeSocket } from 'node:net';
import nodemailer from 'nodemailer';
import type { SMTPTransportOptions } from 'nodemailer/lib/smtp-transport';

// Keep Nodemailer's MIME encoding and SMTP implementation. Workers establishes
// the TLS connection itself so Node's DNS/address-family selection is bypassed.
// TLS is always enabled and validated for smtp.gmail.com; credentials never pass
// through a third-party relay or a plaintext connection.
export function createContactTransport(options: SMTPTransportOptions) {
    return nodemailer.createTransport({
        ...options,
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        async getSocket(_options, callback) {
            // Next.js inspects routes under Node during the build. Load this
            // Workers-only module when a request opens its SMTP connection.
            let socket: ReturnType<typeof import('cloudflare:sockets').connect>;
            try {
                const { connect } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ 'cloudflare:sockets');
                socket = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on' });
            } catch (error) {
                callback(error instanceof Error ? error : new Error('SMTP transport unavailable'), false);
                return;
            }
            let connectionTimer: ReturnType<typeof setTimeout>;
            const timeout = new Promise<never>((_resolve, reject) => {
                connectionTimer = setTimeout(() => reject(Object.assign(new Error('SMTP connection timed out'), { code: 'ETIMEDOUT' })), options.connectionTimeout || 10000);
            });
            Promise.race([socket.opened, timeout]).then(() => {
                clearTimeout(connectionTimer);
                const stream = Duplex.fromWeb(socket as unknown as Parameters<typeof Duplex.fromWeb>[0]);
                let idleTimer: ReturnType<typeof setTimeout> | undefined;
                let idleMilliseconds = 0;
                let listening = false;
                const resetTimeout = () => {
                    clearTimeout(idleTimer);
                    if (idleMilliseconds) idleTimer = setTimeout(() => stream.emit('timeout'), idleMilliseconds);
                };
                const connection = Object.assign(stream, {
                    setTimeout(milliseconds: number, listener?: () => void) {
                        idleMilliseconds = milliseconds;
                        if (listener) stream.once('timeout', listener);
                        if (!listening && milliseconds) {
                            // Install only after Nodemailer attaches its own data handler.
                            stream.on('data', resetTimeout);
                            listening = true;
                        }
                        resetTimeout();
                        return connection;
                    },
                });
                socket.closed.catch((error: unknown) => stream.destroy(error instanceof Error ? error : new Error('SMTP socket closed')));
                stream.once('close', () => {
                    clearTimeout(idleTimer);
                    void socket.close().catch(() => {});
                });
                // Nodemailer accepts a connected Duplex here but types it as net.Socket.
                callback(null, { connection: connection as unknown as NodeSocket, secured: true });
            }).catch((error: unknown) => {
                clearTimeout(connectionTimer);
                void socket.close().catch(() => {});
                callback(error instanceof Error ? error : new Error('SMTP connection failed'), false);
            });
        },
    });
}
