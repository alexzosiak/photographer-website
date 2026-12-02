// Process-local protection. Multi-instance hosting needs a shared rate limiter too.
const WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 20;
const state = globalThis as typeof globalThis & {
    adminLoginAttempts?: { count: number; resetAt: number };
};

export function consumeAdminLoginAttempt(now = Date.now()): number {
    if (!state.adminLoginAttempts || state.adminLoginAttempts.resetAt <= now) {
        state.adminLoginAttempts = { count: 0, resetAt: now + WINDOW_MS };
    }
    const bucket = state.adminLoginAttempts;
    if (bucket.count >= MAX_ATTEMPTS) return Math.ceil((bucket.resetAt - now) / 1000);
    bucket.count += 1;
    return 0;
}
