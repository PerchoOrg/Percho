import './globals.css';
import { SITE_DESCRIPTION } from '@/lib/copy/site';
import { APP_STORE_ID } from '@/lib/share/app-links';
import type { Metadata } from 'next';
import { Inter, Source_Serif_4 } from 'next/font/google';
import { type ReactNode, Suspense } from 'react';
import { PageViewBeacon } from './_components/PageViewBeacon';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

// Display serif for headings.
const serifDisplay = Source_Serif_4({
  subsets: ['latin'],
  variable: '--font-serif-display',
  display: 'swap',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: { default: 'Percho', template: '%s | Percho' },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  // Safari's Smart App Banner on every page (phase544). A shared page sets its
  // own, with the page as the app's argument (`sharedPageMetadata`).
  other: { 'apple-itunes-app': `app-id=${APP_STORE_ID}` },
  // Google Search Console's proof that the site is ours (phase1159). It names
  // the owner's property for `https://www.percho.co` and is not a secret.
  verification: { google: '4KDzMnfOFHwNGm4qki3gNB4uHUvGyGJKEui04pKTft8' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${serifDisplay.variable}`}>
      <body className="bg-bg text-ink antialiased">
        {children}
        {/* Reads the address's `?s=`, so it waits for the page (Next's rule for useSearchParams). */}
        <Suspense fallback={null}>
          <PageViewBeacon />
        </Suspense>
      </body>
    </html>
  );
}
