/**
 * The places around a community that its film did not show (phase663) — the
 * page the phone draws where the film's name card used to be.
 *
 *   GET /api/mobile/community/<id-or-slug>/around[?film=1][&lang=<zh|ko|es|vi>]
 *   → 200 AroundDTO | 404 { error } | 500 { error }
 *
 * `film=1` (phase714): the film's own places among the rows. An app from
 * before that does not send it and gets the rows it always did.
 *
 * Everything about what is included lives in `lib/communities/around.ts`.
 */

import { fetchCommunityAround } from '@/lib/communities/around';
import { withInLang } from '@/lib/lang/in-lang';
import { aroundLines } from '@/lib/lang/lines';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed(
  '/api/mobile/community/[id]/around',
  'GET',
  async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    if (!id?.trim()) {
      return NextResponse.json({ error: 'community id or slug required' }, { status: 400 });
    }
    try {
      const withFilm = new URL(req.url).searchParams.get('film') === '1';
      const around = await fetchCommunityAround(id.trim(), { withFilm });
      if (!around) return NextResponse.json({ error: 'community not found' }, { status: 404 });
      // Public and the same for everyone, as the community detail is.
      return NextResponse.json(await withInLang(req, around, aroundLines), {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  },
);
