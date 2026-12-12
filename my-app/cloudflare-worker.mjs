import handler from './.open-next/worker.js';
import { wwwRedirect } from './cloudflare/www-redirect.mjs';

// Preserve OpenNext's named Durable Object exports and all other handlers.
export * from './.open-next/worker.js';
export default {
    ...handler,
    fetch(request, env, ctx) {
        return wwwRedirect(request) ?? handler.fetch(request, env, ctx);
    },
};
