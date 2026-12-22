/**
 * Every live place as a point, for the zoomed-out map (phase531).
 *
 *   GET /api/mobile/map/places
 *   → 200 { places: MapPlaceDTO[] } | 500 { error }
 *
 * What counts as live, and why this is not the viewport endpoint next door,
 * lives with `mapPlaces` in `lib/listings/search.ts`. No input to validate.
 */

import { mapPlaces } from '@/lib/listings/search';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/map/places', 'GET', async function GET() {
  try {
    return NextResponse.json(
      { places: await mapPlaces() },
      // A new film appearing a few minutes late on a continent-wide map is fine.
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
        },
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
});
