import type { NextConfig } from "next";

const publicImageUrl = process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
const imageOrigin = publicImageUrl ? new URL(publicImageUrl.replace(/\/$/, '') + '/') : undefined;

const cloudflare = process.env.DEPLOY_TARGET === 'cloudflare';
const platformAliases: Record<string, string> = cloudflare ? {
  '@/lib/image-processing': './src/lib/platform/images.cloudflare.ts',
  '@/lib/db': './src/lib/platform/db.cloudflare.ts',
  '@/lib/admin-login-limit': './src/lib/platform/admin-login-limit.cloudflare.ts',
  '@/lib/contact-transport': './src/lib/platform/contact-transport.cloudflare.ts',
} : {};

const nextConfig: NextConfig = {
  env: { DEPLOY_TARGET: cloudflare ? 'cloudflare' : 'vercel' },
  turbopack: { resolveAlias: platformAliases },
  webpack(config) {
    if (cloudflare) {
      for (const [name, target] of Object.entries(platformAliases)) {
        config.resolve.alias[name] = require('node:path').resolve(process.cwd(), target);
      }
    }
    return config;
  },
  async headers() {
    return process.env.SITE_NOINDEX === 'true' ? [{
      source: '/:path*',
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }] : [];
  },
  reactCompiler: true,
  // sharp loads native binaries and libvips dynamically from separate packages.
  // Include both in server bundles so Vercel can load the Linux libraries.
  outputFileTracingIncludes: cloudflare ? {} : {
    '/*': ['node_modules/sharp/**/*', 'node_modules/@img/sharp-*/**/*'],
  },
  images: {
    qualities: [75, 90, 100],
    remotePatterns: imageOrigin ? [{
      protocol: imageOrigin.protocol.slice(0, -1) as 'http' | 'https',
      hostname: imageOrigin.hostname,
      port: imageOrigin.port,
      pathname: `${imageOrigin.pathname}**`,
      search: '',
    }] : [],
  },
};

export default nextConfig;
