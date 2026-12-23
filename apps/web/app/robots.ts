/**
 * `percho.co/robots.txt` (phase1155): where the sitemap is, and what is not
 * for a search engine — the console, the review queue, the API and the
 * drawings under `/demos`, which are proposals and carry no "noindex" of
 * their own.
 *
 * `/watch/…` and `/p/…` are NOT closed here: the crawlers that draw a link's
 * card in a chat read this file too, and a shared film or a client's list
 * must keep its card. `/p/…` keeps itself out of search with its own tag.
 */
import { SERVED_ORIGIN } from '@/lib/share/app-links';
import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', disallow: ['/admin', '/review', '/api/', '/auth/', '/demos/'] },
    sitemap: `${SERVED_ORIGIN}/sitemap.xml`,
  };
}
