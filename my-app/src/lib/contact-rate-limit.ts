import { createHash } from 'node:crypto';
import { pool } from '@/lib/db';

let ready: Promise<unknown> | undefined;

// PostgreSQL shares the quota across serverless instances. No visitor email or IP is stored.
function ensureTable() {
    ready ??= pool.query(`
        CREATE TABLE IF NOT EXISTS contact_rate_limits (
            bucket TEXT PRIMARY KEY,
            attempts INTEGER NOT NULL,
            reset_at TIMESTAMPTZ NOT NULL
        )
    `).catch((error: unknown) => {
        ready = undefined;
        throw error;
    });
    return ready;
}

export async function consumeContactAttempt(email: string): Promise<number> {
    await ensureTable();
    const emailHash = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        for (const [bucket, maximum] of [['global', 30], [`email:${emailHash}`, 3]] as const) {
            const result = await client.query(`
                INSERT INTO contact_rate_limits (bucket, attempts, reset_at)
                VALUES ($1, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
                ON CONFLICT (bucket) DO UPDATE SET
                    attempts = CASE WHEN contact_rate_limits.reset_at <= CURRENT_TIMESTAMP
                        THEN 1 ELSE contact_rate_limits.attempts + 1 END,
                    reset_at = CASE WHEN contact_rate_limits.reset_at <= CURRENT_TIMESTAMP
                        THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes' ELSE contact_rate_limits.reset_at END
                WHERE contact_rate_limits.reset_at <= CURRENT_TIMESTAMP OR contact_rate_limits.attempts < $2
                RETURNING bucket
            `, [bucket, maximum]);
            if (result.rows.length === 0) {
                const wait = await client.query(`
                    SELECT CEIL(EXTRACT(EPOCH FROM (reset_at - CURRENT_TIMESTAMP))) AS retry_after
                    FROM contact_rate_limits WHERE bucket = $1
                `, [bucket]);
                await client.query('ROLLBACK');
                return Math.max(1, Number(wait.rows[0].retry_after));
            }
        }
        await client.query('DELETE FROM contact_rate_limits WHERE reset_at <= CURRENT_TIMESTAMP');
        await client.query('COMMIT');
        return 0;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
