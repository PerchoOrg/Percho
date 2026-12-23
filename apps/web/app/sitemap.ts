/**
 * `percho.co/sitemap.xml` (phase1155) — the pages a search engine should
 * know of: the site's own pages and the page of every community and city
 * with a film on show. Until this there was no list, so a place's page was
 * found only if something happened to link to it.
 *
 * Left out on purpose: a shared film (`/watch/…`, the same place as its
 * `/c/…` page), a client's Community Picks (`/p/…`), homes.
 */
import { SERVED_ORIGIN } from '@/lib/share/app-links';
import { fetchSiteData } from '@/lib/site/data';
import type { MetadataRoute } from 'next';

/**
 * Built per request, as the home page is: `fetchSiteData`'s reads do not run
 * at build time, and a prerendered list held the site's pages and no place
 * (phase1155's first deploy). The data itself is cached ten minutes.
 */
export const dynamic = 'force-dynamic';

const SITE_PAGES = [
  '/',
  '/agents',
  '/builders',
  '/about',
  '/contact',
  '/credits',
  '/fair-housing',
  '/privacy',
  '/terms',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { tours, cityTours } = await fetchSiteData();
  return [
    ...SITE_PAGES,
    ...cityTours.map((c) => `/city/${c.slug}`),
    ...tours.map((t) => `/c/${t.slug}`),
  ].map((path) => ({ url: `${SERVED_ORIGIN}${path}` }));
}
