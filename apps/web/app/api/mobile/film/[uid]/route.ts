/**
 * One film's places, subtitles and photographers (phase1593): what the card
 * draws over it, asked for as it is about to play.
 *
 *   GET /api/mobile/film/<Stream id>[?lang=<zh|ko|es|vi>]
 *   → 200 FilmWords (`@percho/shared/lang-served`) | 404 { error } | 500 { error }
 *
 * The CDN's to answer: an id names one cut, which never changes. Its
 * translation comes minutes after it, so a kept copy is asked again after five.
 */
import { fetchFilmWords } from '@/lib/feed/film-words';
import { withInLang } from '@/lib/lang/in-lang';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

const uidSchema = z.string().regex(/^[0-9a-f]{32}$/);

export const GET = timed(
  '/api/mobile/film/[uid]',
  'GET',
  async function GET(req: Request, ctx: { params: Promise<{ uid: string }> }) {
    const uid = uidSchema.safeParse((await ctx.params).uid);
    if (!uid.success) return NextResponse.json({ error: 'a film id is required' }, { status: 400 });
    try {
      const words = await fetchFilmWords(uid.data);
      if (!words) return NextResponse.json({ error: 'film not found' }, { status: 404 });
      return NextResponse.json(await withInLang(req, words, () => []), {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400' },
      });
    } catch (err) {
      console.error('[film] words unavailable', err);
      return NextResponse.json({ error: 'unavailable' }, { status: 500 });
    }
  },
);
