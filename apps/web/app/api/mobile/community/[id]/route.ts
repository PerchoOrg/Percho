/**
 * Mobile community detail endpoint — the destination of the card's
 * "Why people love it →" CTA (owner, 2026-08-02).
 *
 *   GET /api/mobile/community/<id-or-slug>[?lang=<zh|ko|es|vi>]
 *   → 200 CommunityDetailDTO | 404 { error } | 500 { error }
 *
 * Accepts an id or a slug: the feed carries ids, shared links carry slugs — same
 * contract as `/api/mobile/listing/<id>`.
 *
 * Every projection rule — which figures ship, why `avg_income` never will, why
 * this is not spec-v3 §3.3's four-pillar explore page — lives in
 * `lib/communities/detail.ts`. Read that file's header before changing this one.
 */

import { fetchCommunityDetail } from '@/lib/communities/detail';
import { withInLang } from '@/lib/lang/in-lang';
import { communityLines } from '@/lib/lang/lines';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed(
  '/api/mobile/community/[id]',
  'GET',
  async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    if (!id?.trim()) {
      return NextResponse.json({ error: 'community id or slug required' }, { status: 400 });
    }

    try {
      const detail = await fetchCommunityDetail(id.trim(), { basic: true });
      if (!detail) {
        return NextResponse.json({ error: 'community not found' }, { status: 404 });
      }
      // Public and the same for everyone, and ~2 s to build: let the CDN hold it
      // (phase465). Shared-cache only, as on the feed — no `max-age`, so the
      // phone always asks and a rebuilt film shows within the minute.
      const said = await withInLang(req, detail, (d) =>
        d.profile ? communityLines(d.profile) : [],
      );
      return NextResponse.json(said, {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  },
);
