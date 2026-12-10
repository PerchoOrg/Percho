/** @type {import('next').NextConfig} */
// Load the repo-root .env.local (Supabase CLI creds + OPENROUTER_API_KEY live
// there; Next only auto-loads apps/web/.env.local). Vercel has its own env
// config, so skip loading there — also avoids needing dotenv in the build.
import { existsSync } from 'node:fs';
if (!process.env.VERCEL) {
  const envPath = new URL('../../.env.local', import.meta.url).pathname;
  if (existsSync(envPath)) process.loadEnvFile(envPath);
}

const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      // Supabase Storage
      { protocol: 'https', hostname: '*.supabase.co' },
      // Cloudflare Stream thumbnails
      { protocol: 'https', hostname: 'customer-*.cloudflarestream.com' },
      { protocol: 'https', hostname: 'videodelivery.net' },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
    // A dynamic page is fetched again on every visit, not kept in the
    // browser's router cache for 30 s (phase871: the admin's City list came
    // back short of the two newest cities until a reload).
    staleTimes: {
      dynamic: 0,
    },
  },
  // The older web product — the buyer pages and the agent dashboard — was
  // removed in phase816; what it did is in the iOS app. Its addresses are in
  // old messages, bookmarks and search results, so each still leads somewhere.
  async redirects() {
    const to = (destination) => (source) => ({ source, destination, permanent: false });
    return [
      ...[
        '/browse',
        '/browse/:path*',
        '/search',
        '/saved',
        '/saved/:path*',
        '/compare',
        '/profile',
        '/nearby',
        '/communities',
        '/communities/:path*',
        // Signing up and resetting a password happen in the app (phase820).
        '/signup',
        '/forgot-password',
        '/reset-password',
        '/a/:agent',
        // An agent's own listing page; a home from FMLS lives on at `/v/fmls/<id>`.
        '/v/:agent((?!fmls/)[^/]+)/:listing',
      ].map(to('/')),
      ...['/dashboard', '/dashboard/:path*'].map(to('/agents')),
      { source: '/c/:slug/feed', destination: '/c/:slug', permanent: false },
    ];
  },
};

export default nextConfig;
