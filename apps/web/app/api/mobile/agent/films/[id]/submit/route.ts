/**
 * The agent asks for their film (phase426).
 *
 *   POST /api/mobile/agent/films/<id>/submit → 200 { status: 'submitted' } | 401 | 403 | 404 | 409 { error, missing? }
 *
 * Allowed once the draft has what a film needs (`missing` in rules.ts:
 * one item, one from inside the community where any is located). The
 * film is then Percho's to make and to watch before it goes live — the
 * owner's "first batch is watched by us" (2026-11-27).
 */
import { actingAgentId, filmDetail, requireAgent } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/films/[id]/submit',
  'POST',
  async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await ctx.params;
    const owner = await actingAgentId(auth.agent, id);

    const film = await filmDetail(owner, id);
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    if (film.status !== 'draft')
      return NextResponse.json({ error: 'not_a_draft' }, { status: 409 });
    if (film.missing)
      return NextResponse.json({ error: 'needs_material', missing: film.missing }, { status: 409 });

    const { error } = await createServiceClient()
      .from('agent_films')
      .update({ status: 'submitted', submitted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'draft');
    if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    return NextResponse.json({ status: 'submitted' });
  },
);
