/**
 * Percho publishes a Spotlight it has made and watched (phase555; owner
 * 2026-12-02: 「这个如何发布？给我admin一个button」).
 *
 *   POST /api/mobile/agent/films/<id>/publish → 200 { status: 'live' } | 401 | 403 | 404 | 409 { error }
 *
 * The super admin only — the agent asks (`submit`), Percho publishes. Allowed
 * once the Spotlight is submitted and has a finished cut (`canPublish` in
 * rules.ts).
 */
import { canPublish } from '@/lib/agent-films/rules';
import { actingAgentId, filmDetail, requireAgent } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/films/[id]/publish',
  'POST',
  async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    if (!auth.agent.super_admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    const { id } = await ctx.params;

    const film = await filmDetail(await actingAgentId(auth.agent, id), id);
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    if (!canPublish(film.status, film.film !== null))
      return NextResponse.json({ error: 'not_ready' }, { status: 409 });

    const { error } = await createServiceClient()
      .from('agent_films')
      .update({ status: 'live', live_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'submitted');
    if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    return NextResponse.json({ status: 'live' });
  },
);
