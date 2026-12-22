/**
 * The app's words in one language (phase1123).
 *
 *   GET /api/mobile/lang/<zh|ko|es|vi>
 *   → 200 { words, films } (`@percho/shared/lang-served`) | 404 | 500
 *
 * Asked for once a launch by an app that is not in English. The same for
 * everyone, so it is the CDN's to answer; a film cut again shows its English
 * subtitles until its translation is in and this copy has aged out.
 */
import { fetchLangServed } from '@/lib/lang/served';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

const langSchema = z.enum(['zh', 'ko', 'es', 'vi']);

export const GET = timed(
  '/api/mobile/lang/[lang]',
  'GET',
  async function GET(_req: Request, ctx: { params: Promise<{ lang: string }> }) {
    const lang = langSchema.safeParse((await ctx.params).lang);
    if (!lang.success) return NextResponse.json({ error: 'unknown language' }, { status: 404 });
    try {
      return NextResponse.json(await fetchLangServed(lang.data), {
        headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' },
      });
    } catch (err) {
      console.error('[lang] unavailable', err);
      return NextResponse.json({ error: 'unavailable' }, { status: 500 });
    }
  },
);
