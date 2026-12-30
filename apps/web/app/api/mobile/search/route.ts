/**
 * Mobile entity search (phase D).
 *
 *   GET /api/mobile/search?q=<text>[&basic=1]
 *   → 200 SearchResultDTO | 400 { error } | 500 { error }
 *
 * Projection and the two queries live in `lib/listings/search.ts`.
 *
 * `basic=1` (phase1553) is sent by the app that has a card for a place with no
 * film: those places, and metro areas, are then found as filmed ones are.
 *
 * Every answered search is written to `search_log` (phase507) — the words
 * and how many of each kind came back — so "what are people looking for
 * that we don't have" has an answer. A failed write is a warning, never a
 * failed search.
 *
 * A result with no city and no community also says what the words named —
 * a city or a community we hold without a film (phase508,
 * `lib/listings/search-place.ts`) — and the log keeps that kind. Unless they
 * named a city, it also lists the communities they may have meant
 * (phase625), a misspelt name included.
 */

import { basicSlugs } from '@/lib/basic-cards/search';
import { type SearchResultDTO, searchEntities } from '@/lib/listings/search';
import { searchCandidates } from '@/lib/listings/search-place';
import { timed } from '@/lib/site-health/timed';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { parseMobileListingsFlag } from '@/lib/zod/mobile-listings';
import { mobileBasicFlagSchema, mobileSearchQuerySchema } from '@/lib/zod/mobile-search';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/search', 'GET', async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const raw = params.get('q') ?? '';
  const parsed = mobileSearchQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'q must be at least 2 characters' }, { status: 400 });
  }

  const basic = mobileBasicFlagSchema.parse(params.get('basic'));
  try {
    const result = await searchEntities(parsed.data, {
      listings: parseMobileListingsFlag(new URL(req.url)),
      basic,
    });
    // No filmed place came back — schools or homes may have ("roswell"
    // finds Roswell High School), but the buyer asked for a place.
    const noPlace =
      result.cities.length + result.communities.length + (result.areas?.length ?? 0) === 0;
    if (noPlace && result.place?.kind !== 'city') {
      const candidates = await candidatesOrNone(result.q, basic);
      if (candidates.length > 0) result.candidates = candidates;
    }
    await logSearch(result);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
});

async function logSearch(r: SearchResultDTO): Promise<void> {
  const { error } = await createUncachedServiceClient()
    .from('search_log')
    .insert({
      q: r.q,
      // A metro area found is a place found, and is counted with the cities.
      cities: r.cities.length + (r.areas?.length ?? 0),
      communities: r.communities.length,
      listings: r.listings.length,
      schools: r.schools.length,
      place_kind: r.place?.kind ?? null,
    });
  if (error) console.warn('[mobile-search] log write failed', error.message);
}

/** Extra, like the place: a failed read leaves the plain request button. */
async function candidatesOrNone(q: string, basic: boolean) {
  try {
    const found = await searchCandidates(q);
    if (!basic) return found;
    // One with a basic card opens it, as one with a film does.
    const slugs = await basicSlugs(
      createUncachedServiceClient(),
      found.flatMap((c) => (c.slug ? [] : [c.id])),
    );
    return found.map((c) => {
      const slug = c.slug ?? slugs.get(c.id);
      return slug ? { ...c, slug } : c;
    });
  } catch (err) {
    console.warn(
      '[mobile-search] candidates read failed',
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}
