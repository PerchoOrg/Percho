import { citySlug } from '@/lib/cities/add-city';
import { cityViolentCrime, countyViolentCrime } from '@/lib/cities/links';
import { createUncachedServiceClient } from '@/lib/supabase/server';
/**
 * Which police force serves a community, and the violent crime it reported
 * (phase1563).
 *
 * Until now a community's page took the figure of the city in its ADDRESS. An
 * address says which post office delivers there: of the 367 communities that
 * showed a figure, 122 lie outside that city's limits, where its police do
 * not answer (25 of the 36 "in Suwanee"). Owner, 2026-12-30, of showing the
 * force that has the place: 「可以按照你的来」.
 *
 * The force is the city's where the community lies inside the limits of a
 * city with police of its own, and the county's anywhere else. It is looked
 * up once a community by `scripts/admin/import-community-police.ts` and kept
 * in `community_page_data`, kind `police`.
 */
import type { CityDetailDTO } from '@percho/shared/city';
import { z } from 'zod';

const policeSchema = z.object({
  level: z.enum(['city', 'county']),
  /** "Suwanee", "Forsyth" */
  name: z.string().min(1),
  state: z.string().length(2),
});
export type PoliceFacts = z.infer<typeof policeSchema>;

export type PoliceCrime = NonNullable<CityDetailDTO['violentCrime']> & {
  level: 'city' | 'county';
  /** "Suwanee", "Forsyth County" */
  place: string;
};

/**
 * The force at a point: the city whose limits it lies in where that city has
 * police of its own, or else its county's. PURE.
 */
export function forceAt(
  at: { city?: string | undefined; county: string; state: string },
  forces: { cities: ReadonlySet<string>; counties: ReadonlySet<string> },
): PoliceFacts | null {
  if (at.city && forces.cities.has(citySlug(at.city, at.state)))
    return { level: 'city', name: at.city, state: at.state };
  return forces.counties.has(citySlug(at.county, at.state))
    ? { level: 'county', name: at.county, state: at.state }
    : null;
}

/** What that force reported; nothing where the file has no figure for it. */
export function policeCrimeOf(police: PoliceFacts | null): PoliceCrime | undefined {
  if (!police) return undefined;
  const slug = citySlug(police.name, police.state);
  const city = police.level === 'city';
  const figure = city ? cityViolentCrime(slug) : countyViolentCrime(slug);
  if (!figure) return undefined;
  return {
    ...figure,
    level: police.level,
    place: city ? police.name : `${police.name} County`,
  };
}

/** The force kept for a community. Never throws: a page without it has no Crime. */
export async function fetchPolice(communityId: string): Promise<PoliceFacts | null> {
  const { data, error } = await createUncachedServiceClient()
    .from('community_page_data')
    .select('data')
    .eq('community_id', communityId)
    .eq('kind', 'police')
    .maybeSingle();
  if (error) console.warn('[community] police unavailable', error);
  const parsed = policeSchema.safeParse(data?.data);
  return parsed.success ? parsed.data : null;
}

/**
 * The county force that serves a city with no police of its own, kept on its
 * row by `city:basics` (phase1686). A city that has its own and no figure
 * shows none: the county's would be of somewhere else. PURE.
 */
export function countyForce(pageData: unknown): PoliceFacts | null {
  const kept = policeSchema.safeParse((pageData as { police?: unknown } | null)?.police);
  return kept.success && kept.data.level === 'county' ? kept.data : null;
}
