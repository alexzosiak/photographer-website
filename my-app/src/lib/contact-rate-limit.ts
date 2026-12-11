import { createHash } from 'node:crypto';
import { consumeDatabaseLimit } from '@/lib/database-rate-limit';

export async function consumeContactAttempt(email: string): Promise<number> {
    const emailHash = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
    return consumeDatabaseLimit([['global', 30], [`email:${emailHash}`, 3]], 15 * 60);
}
