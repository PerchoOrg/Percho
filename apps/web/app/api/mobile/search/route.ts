/**
 * Mobile entity search (phase D).
 *
 *   GET /api/mobile/search?q=<text>
 *   → 200 SearchResultDTO | 400 { error } | 500 { error }
 *
 * Projection and the two queries live in `lib/listings/search.ts`.
 *
 * Every answered search is written to `search_log` (phase507) — the words
 * and how many of each kind came back — so "what are people looking for
 * that we don't have" has an answer. A failed write is a warning, never a
 * failed search.
 */

import { type SearchResultDTO, searchEntities } from '@/lib/listings/search';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { parseMobileListingsFlag } from '@/lib/zod/mobile-listings';
import { mobileSearchQuerySchema } from '@/lib/zod/mobile-search';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('q') ?? '';
  const parsed = mobileSearchQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'q must be at least 2 characters' }, { status: 400 });
  }

  try {
    const result = await searchEntities(parsed.data, {
      listings: parseMobileListingsFlag(new URL(req.url)),
    });
    await logSearch(result);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function logSearch(r: SearchResultDTO): Promise<void> {
  const { error } = await createUncachedServiceClient().from('search_log').insert({
    q: r.q,
    cities: r.cities.length,
    communities: r.communities.length,
    listings: r.listings.length,
    schools: r.schools.length,
  });
  if (error) console.warn('[mobile-search] log write failed', error.message);
}
