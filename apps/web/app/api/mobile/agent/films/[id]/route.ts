/**
 * One of the agent's films, with its material (phase426).
 *
 *   GET /api/mobile/agent/films/<id> → 200 { film } | 401 | 403 | 404
 *
 *   PATCH /api/mobile/agent/films/<id> body { showName?, narration? } → 200 { film } | 400 | 404 | 409
 *
 * Another agent's film reads as 404, not 403: the id says nothing about
 * whether it exists. PATCH sets the Spotlight's two options (phase439):
 * whether the agent's name and photo ride on the video, and whose voice
 * narrates it — the agent's needs a recorded voice first (409 `no_voice`).
 * A change is picked up the next time Percho cuts the Spotlight.
 */
import { filmDetail, requireAgent } from '@/lib/agent-films/server';
import { createServiceClient } from '@/lib/supabase/server';
import { FilmOptions } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  const { id } = await params;
  const film = await filmDetail(auth.agent.id, id);
  if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ film });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = FilmOptions.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  if (parsed.data.narration === 'agent' && !auth.agent.voice_id) {
    return NextResponse.json({ error: 'no_voice' }, { status: 409 });
  }

  const patch = {
    ...(parsed.data.showName !== undefined ? { show_name: parsed.data.showName } : {}),
    ...(parsed.data.narration !== undefined ? { narration: parsed.data.narration } : {}),
  };
  const { data, error } = await createServiceClient()
    .from('agent_films')
    .update(patch)
    .eq('id', id)
    .eq('agent_id', auth.agent.id)
    .select('id');
  if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ film: await filmDetail(auth.agent.id, id) });
}
