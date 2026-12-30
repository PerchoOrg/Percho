/**
 * The basic card of a place with no film (phase1554).
 *
 *   GET /api/mobile/basic?kind=community|city|area&slug=<slug>   that place's card
 *   GET /api/mobile/basic?in=<city slug>                         its communities' cards
 *   → 200 { pool } | 400 { error } | 500 { error }
 *
 * The feed's pool shape, on an address of its own: the feed never deals one,
 * and an app from before it never asks. An empty pool is a place with a film,
 * or with no card. What a card holds: `lib/basic-cards/read.ts`.
 */
import { fetchBasicCard, fetchBasicWithin } from '@/lib/basic-cards/read';
import { timed } from '@/lib/site-health/timed';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { mobileBasicSchema } from '@/lib/zod/mobile-basic';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/basic', 'GET', async function GET(req: Request) {
  const parsed = mobileBasicSchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: 'kind and slug, or in, required' }, { status: 400 });
  }
  try {
    const sb = createUncachedServiceClient();
    const ask = parsed.data;
    const pool = await ('in' in ask
      ? fetchBasicWithin(sb, ask.in)
      : fetchBasicCard(sb, ask.kind, ask.slug));
    // The same for everyone, as the feed's answer is.
    return NextResponse.json(
      { pool },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
});
