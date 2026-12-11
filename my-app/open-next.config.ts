import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Dynamic pages read Neon on request. No extra R2 cache bucket is needed.
export default defineCloudflareConfig({});
