import type { NextConfig } from "next";

const publicImageUrl = process.env.R2_PUBLIC_URL || process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
const imageOrigin = publicImageUrl ? new URL(publicImageUrl.replace(/\/$/, '') + '/') : undefined;

const nextConfig: NextConfig = {
  reactCompiler: true,
  // sharp loads native binaries and libvips dynamically from separate packages.
  // Include both in server bundles so Vercel can load the Linux libraries.
  outputFileTracingIncludes: {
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
