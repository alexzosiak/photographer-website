import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // sharp loads native binaries and libvips dynamically from separate packages.
  // Include both in server bundles so Vercel can load the Linux libraries.
  outputFileTracingIncludes: {
    '/*': ['node_modules/sharp/**/*', 'node_modules/@img/sharp-*/**/*'],
  },
  images: {
    qualities: [75, 90, 100],
  },
};

export default nextConfig;
