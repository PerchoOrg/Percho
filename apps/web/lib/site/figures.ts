/**
 * The three counts the Agents page prints under its headline (owner,
 * 2026-12-29: 「读实际数」), read rather than written so nobody edits them:
 *   - tours: neighborhoods and cities whose tour is on show, as the site lists them;
 *   - facts: the "Good to know" and "Trade-off" lines printed on those
 *     neighborhoods' pages (`profile.facts`);
 *   - homes: FMLS homes for sale — Active alone, not the ones under contract
 *     or pending that stay on show.
 */
import { fetchSiteData } from '@/lib/site/data';
import { readByIds } from '@/lib/supabase/paginate';
import { createUncachedAnonClient } from '@/lib/supabase/server';
import { communityFactsSchema } from '@/lib/zod/community-profile';
import { unstable_cache } from 'next/cache';

export type SiteFigures = { tours: number; facts: number; homes: number };

/** 858 → "800+": the hundred it has passed, so what is printed is never more than there is. */
export function atLeast(n: number): string {
  if (n < 100) return String(n);
  return `${(Math.floor(n / 100) * 100).toLocaleString('en-US')}+`;
}

const readSiteFigures = unstable_cache(
  async (): Promise<SiteFigures> => {
    const { tours, cityTours } = await fetchSiteData();
    // Thrown, so an empty read is not kept for an hour (see `readSiteData`).
    if (tours.length === 0) throw new Error('no tours were read');
    const sb = createUncachedAnonClient();
    const [homes, places] = await Promise.all([
      sb
        .from('listings')
        .select('id', { count: 'exact', head: true })
        .eq('source', 'fmls_bridge')
        .eq('status', 'active')
        .eq('home_details->>status', 'Active'),
      readByIds(
        tours.map((t) => t.slug),
        (batch, from, to) =>
          sb
            .from('communities')
            .select('id, facts:profile->facts')
            .in('slug', batch)
            .order('id')
            .range(from, to),
      ),
    ]);
    if (homes.error || homes.count === null) throw new Error('homes were not counted');
    const facts = places.reduce((n, p) => {
      const read = communityFactsSchema.safeParse(p.facts);
      return read.success ? n + read.data.good.length + read.data.watch.length : n;
    }, 0);
    return { tours: tours.length + cityTours.length, facts, homes: homes.count };
  },
  ['site-figures:v1'],
  { revalidate: 3600 },
);

/** Null when they could not be read: the page then goes out without them. */
export async function fetchSiteFigures(): Promise<SiteFigures | null> {
  try {
    return await readSiteFigures();
  } catch (err) {
    console.warn('[site] figures unavailable', err instanceof Error ? err.message : err);
    return null;
  }
}
