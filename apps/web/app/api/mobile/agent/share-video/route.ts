/**
 * A film as a video file, for an agent to post where a link cannot go —
 * Instagram, Rednote (phase592).
 *
 *   POST /api/mobile/agent/share-video   body { kind, slug }
 *     → 200 { url, percent } | 400 | 401 | 403 { error: 'not_offered' }
 *       | 404 { error: 'no_film' } | 503 { error: 'try_later' }
 *
 * Refused to everyone while `VIDEO_DOWNLOADS` is off (phase1627). What
 * follows is how it answers when it is on.
 *
 * `url` is the MP4 once it is made, null while it is being made (`percent`
 * says how far) — the app asks again. The file is the film's share cut
 * (`lib/share/share-cut.ts`): Percho's mark over it and one closing page.
 * Every agent gets it (owner 2026-12-03, phase624); an agent with
 * `agents.video_share_enabled` — the paid part — gets a cut whose closing
 * page carries their own card. There is no other file: when the cut cannot
 * be had the answer is 503, never the film without its mark.
 * A home has no such file: an FMLS listing's film stays on percho.co.
 */
import { requireAgent, shareCardEnabled, shareCut, sharedFilm } from '@/lib/agent-films/server';
import { VIDEO_DOWNLOADS, agentSharer } from '@/lib/share/share-cut';
import { timed } from '@/lib/site-health/timed';
import { ShareVideo } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/share-video',
  'POST',
  async function POST(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    if (!VIDEO_DOWNLOADS) return NextResponse.json({ error: 'not_offered' }, { status: 403 });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }
    const parsed = ShareVideo.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

    const film = await sharedFilm(auth.agent.id, parsed.data);
    if (!film) return NextResponse.json({ error: 'no_film' }, { status: 404 });

    const carded = await shareCardEnabled(auth.agent.id);
    const cut = await shareCut(film.uid, carded ? auth.agent.id : null, {
      place: film.place,
      sub: film.sub,
      trimS: film.trimS,
      sharer: carded ? agentSharer(auth.agent, film.own) : null,
    });
    if (cut === 'later') return NextResponse.json({ error: 'try_later' }, { status: 503 });
    return NextResponse.json(cut);
  },
);
