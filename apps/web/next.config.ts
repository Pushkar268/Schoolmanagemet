import path from 'node:path';
import type { NextConfig } from 'next';

// The browser only ever talks to this origin. /api/* is forwarded to the
// API, so sign-in cookies are first-party and no CORS is needed.
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

// The Docker image sets NEXT_OUTPUT=standalone: a self-contained server
// with only the files it needs. Rewrites are fixed at build time, so the
// image is built with API_URL pointing at the API container.
const standalone = process.env.NEXT_OUTPUT === 'standalone';

const nextConfig: NextConfig = {
  ...(standalone && {
    output: 'standalone',
    outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  }),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
