import withPWAInit from 'next-pwa';
import defaultCaching from 'next-pwa/cache.js';

const withPWA = withPWAInit({
  dest: 'public',
  register: true,
  skipWaiting: true,
  runtimeCaching: [
    {
      urlPattern: ({ url }) => url.pathname === '/api/tech-provider/contact-names' ||
        /^\/api\/v2\/meta\/connections\/[^/]+\/(messages|conversations)(\/|$)/.test(url.pathname),
      handler: 'NetworkOnly',
    },
    ...defaultCaching,
  ],
  disable: process.env.NODE_ENV === 'development',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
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