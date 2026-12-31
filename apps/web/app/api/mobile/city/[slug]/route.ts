/**
 * Mobile city detail endpoint — the destination of the city card's Explore
 * link (phase327).
 *
 *   GET /api/mobile/city/<slug>[?lang=<zh|ko|es|vi>]
 *   → 200 CityDetailDTO | 400 { error } | 404 { error } | 500 { error }
 *
 * What a city page carries, and why it has no safety figure, lives in
 * `packages/shared/src/city.ts` and `lib/cities/detail.ts`.
 */

import { fetchCityDetail } from '@/lib/cities/detail';
import { withInLang } from '@/lib/lang/in-lang';
import { cityLines } from '@/lib/lang/lines';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

/** `cities.slug`: "suwanee-ga". */
const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);

export const GET = timed(
  '/api/mobile/city/[slug]',
  'GET',
  async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
    const parsed = slugSchema.safeParse((await ctx.params).slug);
    if (!parsed.success) {
      return NextResponse.json({ error: 'a city slug is required' }, { status: 400 });
    }

    try {
      const detail = await fetchCityDetail(parsed.data, { basic: true });
      if (!detail) return NextResponse.json({ error: 'city not found' }, { status: 404 });
      // Held by the CDN as a community's page is (phase1595): a change shows
      // within the minute, and for three the first to ask may see the one before.
      return NextResponse.json(await withInLang(req, detail, cityLines), {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  },
);
