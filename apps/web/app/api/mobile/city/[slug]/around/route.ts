/**
 * The page after a city's film (phase714): the places inside the city, the
 * film's among them, and where the city sits — what the phone draws where the
 * film's name card used to be.
 *
 *   GET /api/mobile/city/<id-or-slug>/around[?lang=<zh|ko|es|vi>]
 *   → 200 AroundDTO | 404 { error } | 500 { error }
 *
 * Everything about what is included lives in `lib/communities/around.ts`.
 */

import { type AroundDTO, fetchCityAround } from '@/lib/communities/around';
import { withInLang } from '@/lib/lang/in-lang';
import { aroundLines } from '@/lib/lang/lines';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

/** With the names on its map, which are lines of the city's page: "Downtown Seattle". */
const linesOf = (around: AroundDTO) => [
  ...aroundLines(around),
  ...(around.region?.anchors ?? []).map((a) => a.name),
];

export const GET = timed(
  '/api/mobile/city/[slug]/around',
  'GET',
  async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
    const { slug } = await ctx.params;
    if (!slug?.trim()) {
      return NextResponse.json({ error: 'city id or slug required' }, { status: 400 });
    }
    try {
      const around = await fetchCityAround(slug.trim());
      if (!around) return NextResponse.json({ error: 'city not found' }, { status: 404 });
      // Public and the same for everyone, as the city detail is.
      return NextResponse.json(await withInLang(req, around, linesOf), {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  },
);
