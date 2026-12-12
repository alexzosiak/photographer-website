declare module 'cloudflare:sockets' {
    export type Socket = {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
        opened: Promise<unknown>;
        closed: Promise<unknown>;
        close(): Promise<void>;
    };
    export function connect(
        address: { hostname: string; port: number },
        options: { secureTransport: 'on' },
    ): Socket;
}
