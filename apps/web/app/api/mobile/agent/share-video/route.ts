/**
 * A film as a video file, for an agent to post where a link cannot go —
 * Instagram, Rednote (phase592; owner 2026-12-03: 「video需要下载这个属于收费
 * 项目 可以给我和vivian权限」).
 *
 *   POST /api/mobile/agent/share-video   body { kind, slug }
 *     → 200 { url, percent } | 400 | 401 | 403 { error: 'not_enabled' } | 404 { error: 'no_film' } | 502
 *
 * `url` is the MP4 once it is made, null while it is being made (`percent`
 * says how far) — the app asks again. The file is the film's share cut
 * (`lib/share/share-cut.ts`); the film as Cloudflare holds it when that
 * cannot be had. Only an agent with
 * `agents.video_share_enabled`; the film is the one their share link plays.
 * A home has no such file: an FMLS listing's film stays on percho.co.
 */
import { requireAgent, shareCut, sharedFilmUid, videoShareAllowed } from '@/lib/agent-films/server';
import { requestDownload } from '@/lib/cloudflare/stream';
import { ShareVideo } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = ShareVideo.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

  if (!(await videoShareAllowed(auth.agent.id)))
    return NextResponse.json({ error: 'not_enabled' }, { status: 403 });

  const uid = await sharedFilmUid(auth.agent.id, parsed.data);
  if (!uid) return NextResponse.json({ error: 'no_film' }, { status: 404 });

  // The share cut — Percho's mark and the closing card (phase598) — when it
  // is there or on its way; otherwise the film as it is.
  const cut = await shareCut(auth.agent, uid);
  if (cut) return NextResponse.json(cut);

  try {
    return NextResponse.json(await requestDownload(uid));
  } catch (e) {
    console.error('[mobile/agent/share-video] download failed', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'download_failed' }, { status: 502 });
  }
}
