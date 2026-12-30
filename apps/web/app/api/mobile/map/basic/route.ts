/**
 * The places with a basic card, for the map (phase1566).
 *
 *   GET /api/mobile/map/basic?minLat=…&maxLat=…&minLng=…&maxLng=…
 *   → 200 { communities }        those inside the view
 *   GET /api/mobile/map/basic
 *   → 200 { cities, areas }      all of them, once a visit
 *
 * Apart from the viewport endpoint next door: the places with a film must not
 * wait for these. `mapBasic` in `lib/listings/search.ts`.
 */
import { mapBasic } from '@/lib/listings/search';
import { timed } from '@/lib/site-health/timed';
import { mobileMapBoundsSchema } from '@/lib/zod/mobile-map';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/map/basic', 'GET', async function GET(req: Request) {
  const asked = Object.fromEntries(new URL(req.url).searchParams);
  const wide = Object.keys(asked).length === 0;
  const parsed = wide ? undefined : mobileMapBoundsSchema.safeParse(asked);
  if (parsed && !parsed.success) {
    return NextResponse.json({ error: 'invalid bounds' }, { status: 400 });
  }
  try {
    return NextResponse.json(await mapBasic(parsed?.data), {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
});
