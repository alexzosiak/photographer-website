import { neon, Client } from '@neondatabase/serverless';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { Pool } from 'pg';

// Keep SQL and transaction call sites identical on both platforms. HTTP reads have
// no persistent sockets; transactions get a dedicated WebSocket per checkout.
export const pool = {
    async query(text: string, values?: unknown[]) {
        const sql = neon(process.env.DATABASE_URL!);
        return sql.query(text, values ?? [], { fullResults: true });
    },
    async connect() {
        const client = new Client({ connectionString: process.env.DATABASE_URL });
        await client.connect();
        let released = false;
        return {
            query: client.query.bind(client),
            release() {
                if (released) return;
                released = true;
                getCloudflareContext().ctx.waitUntil(client.end());
            },
        };
    },
} as unknown as Pick<Pool, 'query' | 'connect'>;
