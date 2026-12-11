import { pool } from '@/lib/db';

// PostgreSQL shares the quota across serverless instances. No visitor email or IP is stored.
async function ensureTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS contact_rate_limits (
            bucket TEXT PRIMARY KEY,
            attempts INTEGER NOT NULL,
            reset_at TIMESTAMPTZ NOT NULL
        )
    `);
}

export async function consumeDatabaseLimit(buckets: readonly (readonly [string, number])[], windowSeconds: number): Promise<number> {
    await ensureTable();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        for (const [bucket, maximum] of buckets) {
            const result = await client.query(`
                INSERT INTO contact_rate_limits (bucket, attempts, reset_at)
                VALUES ($1, 1, CURRENT_TIMESTAMP + ($3 * INTERVAL '1 second'))
                ON CONFLICT (bucket) DO UPDATE SET
                    attempts = CASE WHEN contact_rate_limits.reset_at <= CURRENT_TIMESTAMP
                        THEN 1 ELSE contact_rate_limits.attempts + 1 END,
                    reset_at = CASE WHEN contact_rate_limits.reset_at <= CURRENT_TIMESTAMP
                        THEN CURRENT_TIMESTAMP + ($3 * INTERVAL '1 second') ELSE contact_rate_limits.reset_at END
                WHERE contact_rate_limits.reset_at <= CURRENT_TIMESTAMP OR contact_rate_limits.attempts < $2
                RETURNING bucket
            `, [bucket, maximum, windowSeconds]);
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
