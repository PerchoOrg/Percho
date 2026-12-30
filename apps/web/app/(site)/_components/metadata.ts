import { HERO_TOUR, SITE_DESCRIPTION } from '@/lib/copy/site';
import { fetchSiteData, pickTours } from '@/lib/site/data';
import type { Metadata } from 'next';

/** A site page's title, line and link card — the card's picture is the tour the Buyers page opens on. */
export async function siteMetadata(page: {
  title: string;
  description?: string;
  path: string;
}): Promise<Metadata> {
  const description = page.description ?? SITE_DESCRIPTION;
  const [hero] = pickTours((await fetchSiteData()).tours, [HERO_TOUR], 1);
  const images = hero ? [{ url: hero.cover }] : undefined;
  return {
    title: { absolute: page.title },
    description,
    alternates: { canonical: page.path },
    openGraph: {
      type: 'website',
      siteName: 'Percho',
      title: page.title,
      description,
      url: page.path,
      ...(images ? { images } : {}),
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title: page.title, description },
  };
}
