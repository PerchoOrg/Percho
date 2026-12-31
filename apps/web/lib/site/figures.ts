/**
 * What the Agents page prints of what Percho covers (owner, 2026-12-29:
 * 「读实际数」), read rather than written so nobody edits it:
 *   - what is counted every night on the Mac, `site_coverage`: neighborhoods,
 *     tours, facts, cities, metro areas, and the map (phase1623);
 *   - homes: FMLS homes for sale — Active alone, not the ones under contract
 *     or pending that stay on show.
 */
import { createUncachedAnonClient } from '@/lib/supabase/server';
import { unstable_cache } from 'next/cache';

export type SiteFigures = {
  neighborhoods: number;
  tours: number;
  facts: number;
  cities: number;
  areas: number;
  homes: number;
  /** The map, by when it was drawn (`/api/site/coverage-map`). */
  mapUrl: string;
};

/** 858 → "800+": the step it has passed, so what is printed is never more than there is. */
export function atLeast(n: number, step = 100): string {
  if (n < step) return String(n);
  return `${(Math.floor(n / step) * step).toLocaleString('en-US')}+`;
}

const readSiteFigures = unstable_cache(
  async (): Promise<SiteFigures> => {
    const sb = createUncachedAnonClient();
    const [homes, coverage] = await Promise.all([
      sb
        .from('listings')
        .select('id', { count: 'exact', head: true })
        .eq('source', 'fmls_bridge')
        .eq('status', 'active')
        .eq('home_details->>status', 'Active'),
      sb
        .from('site_coverage')
        .select('neighborhoods, tours, facts, cities, areas, made_at')
        .maybeSingle(),
    ]);
    // Thrown, so a failed read is not kept for an hour (see `readSiteData`).
    if (homes.error || homes.count === null) throw new Error('homes were not counted');
    if (!coverage.data) throw new Error(coverage.error?.message ?? 'nothing counted yet');
    const { made_at, ...counts } = coverage.data;
    const mapUrl = `/api/site/coverage-map?v=${Date.parse(made_at)}`;
    return { ...counts, homes: homes.count, mapUrl };
  },
  ['site-figures:v2'],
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
