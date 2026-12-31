/**
 * Mobile metro area detail endpoint — the destination of the area card's
 * Explore link (phase1461).
 *
 *   GET /api/mobile/area/<slug>[?lang=<zh|ko|es|vi>]
 *   → 200 AreaDetailDTO | 400 { error } | 404 { error } | 500 { error }
 *
 * What an area's page carries lives in `packages/shared/src/area.ts` and
 * `lib/cities/area-detail.ts`.
 */

import { areasOffShow, fetchAreaDetail } from '@/lib/cities/area-detail';
import { withInLang } from '@/lib/lang/in-lang';
import { areaLines } from '@/lib/lang/lines';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

/** `metro_areas.slug`: "greater-atlanta-ga". */
const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);

export const GET = timed(
  '/api/mobile/area/[slug]',
  'GET',
  async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
    const parsed = slugSchema.safeParse((await ctx.params).slug);
    if (!parsed.success) {
      return NextResponse.json({ error: 'an area slug is required' }, { status: 400 });
    }

    try {
      const detail = await fetchAreaDetail(parsed.data, { offShow: areasOffShow(), basic: true });
      if (!detail) return NextResponse.json({ error: 'area not found' }, { status: 404 });
      // Held by the CDN as a community's page is (phase1595): a change shows
      // within the minute, and for three the first to ask may see the one before.
      return NextResponse.json(await withInLang(req, detail, areaLines), {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  },
);
