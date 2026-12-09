import withPWAInit from 'next-pwa';
import runtimeCaching from 'next-pwa/cache.js';

const withPWA = withPWAInit({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  runtimeCaching: [
    {
      urlPattern: ({ url, request, sameOrigin }) => (
        (sameOrigin && /^\/(?:apps|api)\/whatsapp(?:\/|$)/.test(url.pathname)) ||
        request.cache === 'no-store'
      ),
      handler: 'NetworkOnly',
      options: { fetchOptions: { cache: 'no-store' } },
    },
    ...runtimeCaching,
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: '/api/whatsapp/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/',
        destination: '/signin',
        permanent: false,
      },
    ];
  },
  experimental: {
    missingSuspenseWithCSRBailout: false,
  },
};

export default withPWA(nextConfig);
