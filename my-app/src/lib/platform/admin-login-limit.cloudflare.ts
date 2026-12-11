import { consumeDatabaseLimit } from '@/lib/database-rate-limit';

export async function consumeAdminLoginAttempt(): Promise<number> {
    return consumeDatabaseLimit([['admin-login:global', 20]], 5 * 60);
}
