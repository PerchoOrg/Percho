/**
 * `percho.co/sitemap.xml` (phase1155) — the pages a search engine should
 * know of: the site's own.
 *
 * Left out on purpose: a community's and a city's page, which are for admins
 * (phase1632; they were listed until then), a shared film (`/watch/…`), a
 * client's Community Picks (`/p/…`), homes.
 */
import { siteOrigin } from '@/lib/share/app-links';
import type { MetadataRoute } from 'next';

const SITE_PAGES = [
  '/',
  '/buyers',
  '/builders',
  '/about',
  '/contact',
  '/credits',
  '/fair-housing',
  '/privacy',
  '/terms',
];

export default function sitemap(): MetadataRoute.Sitemap {
  return SITE_PAGES.map((path) => ({ url: `${siteOrigin()}${path}` }));
}
