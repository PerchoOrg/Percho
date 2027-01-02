/**
 * What the page of a city with no film says of the city itself (phase1682):
 * the same sections a researched city's has, from the same sources, without
 * the research. Its people, rent and prices are the Census Bureau's, who
 * finishes high school Georgia's own count (phase1686), its drives
 * OpenStreetMap's, and what is next for it one search by Codex. Owner,
 * 2027-01-01: a basic card's page has everything a filmed one's has but the
 * film.
 *
 * Kept in `cities.page_data.basics` by `pnpm city:basics`; a profile, once the
 * city has one, is read and this is not.
 */
import { NO_FUNDAMENTALS } from '@/lib/basic-cards/card';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import type { CityFundamentals } from '@percho/shared/city';
import type { z } from 'zod';

export const cityBasicsSchema = cityProfileSchema
  .pick({
    locationNote: true,
    stats: true,
    compare: true,
    growth: true,
    education: true,
    gettingAround: true,
    planning: true,
    sources: true,
  })
  .partial();
export type CityBasics = z.infer<typeof cityBasicsSchema>;

/** The basics kept for a city over nothing at all. PURE. */
export function basicFundamentals(pageData: unknown): CityFundamentals {
  const kept = cityBasicsSchema.safeParse((pageData as { basics?: unknown } | null)?.basics);
  return { ...NO_FUNDAMENTALS, ...(kept.success ? kept.data : {}) } as CityFundamentals;
}

/** The ZIP most of a city's communities are in, kept beside its basics (`page_data.zip`). PURE. */
export function basicZip(pageData: unknown): string[] {
  const zip = (pageData as { zip?: unknown } | null)?.zip;
  return typeof zip === 'string' && /^\d{5}$/.test(zip) ? [zip] : [];
}
