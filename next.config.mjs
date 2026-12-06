import withPWAInit from 'next-pwa';
import defaultCaching from 'next-pwa/cache.js';

const withPWA = withPWAInit({
  dest: 'public',
  register: true,
  skipWaiting: true,
  runtimeCaching: [
    // Never cache our own API routes. The default rules kept /api/ answers for
    // 24 hours and served them when the server took over 10 s; WhatsApp routes
    // send the organisation in a header, so one organisation could be shown
    // another's cached messages.
    {
      urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/api/'),
      handler: 'NetworkOnly',
    },
    // Never cache calls made straight to the backend services (PeakData and
    // others on Google Cloud Run).
    {
      urlPattern: ({ url }) => url.hostname.endsWith('.run.app'),
      handler: 'NetworkOnly',
    },
    {
      urlPattern: ({ url }) => url.pathname === '/api/tech-provider/contact-names' || url.pathname.startsWith('/api/tech-provider/directory/') ||
        /^\/api\/v2\/meta\/connections\/[^/]+\/(messages|conversations|campaigns|contacts|analytics)(\/|$)/.test(url.pathname),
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