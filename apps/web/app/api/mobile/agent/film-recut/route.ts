/**
 * One re-cut for a community's film, with every photo ruling made on it
 * (phase611; owner 2026-12-03: 「recut button不是每张图片 应该是全局的 在explore页面里
 * 显示」).
 *
 *   GET  /api/mobile/agent/film-recut?slug=<community>
 *     → 200 { deleted, reframed, busy } | 400 | 401 | 403 | 404
 *   POST /api/mobile/agent/film-recut   body { slug }
 *     → 200 { removed, rendering, rewritten } | 400 | 401 | 403 | 404
 *       | 409 { error: 'busy' | 'nothing_to_do' | 'too_few_shots' | 'no_film' } | 502
 *
 * The owner only. GET says what a re-cut would change — shots whose photo was
 * deleted, shots whose framing is newer than their clip — and whether one is
 * already on its way. POST writes the new cut (`lib/poi/film-recut.ts`); the
 * film on the phone changes a few minutes later, when its clips have rendered
 * and it has been assembled.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { pendingFilmChanges, recutFilm } from '@/lib/poi/film-recut';
import { createServiceClient } from '@/lib/supabase/server';
import { FilmRecut } from '@/lib/zod/subject-box';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A re-cut may rewrite a few narration lines, one model call each.
export const maxDuration = 120;

async function communityId(slug: string): Promise<string | null> {
  const { data } = await createServiceClient()
    .from('communities')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  return data?.id ?? null;
}

export async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  if (!auth.agent.super_admin) return NextResponse.json({ error: 'not_yours' }, { status: 403 });

  const parsed = FilmRecut.safeParse({ slug: new URL(req.url).searchParams.get('slug') });
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  const id = await communityId(parsed.data.slug);
  if (!id) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json(await pendingFilmChanges(createServiceClient(), id));
}

export async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  if (!auth.agent.super_admin) return NextResponse.json({ error: 'not_yours' }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = FilmRecut.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  const id = await communityId(parsed.data.slug);
  if (!id) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const result = await recutFilm(createServiceClient(), id);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 409 });
    return NextResponse.json({
      removed: result.removed,
      rendering: result.rendering,
      rewritten: result.rewritten,
    });
  } catch (e) {
    console.error('[mobile/agent/film-recut] failed', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'recut_failed' }, { status: 502 });
  }
}
