/**
 * The agent asks for a new version of their live Spotlight (phase446).
 *
 *   POST /api/mobile/agent/films/<id>/remake → 200 { film } | 401 | 403 | 404 | 409 { error }
 *
 * Allowed when the Spotlight has a cut and photos or videos newer than it
 * (`remakeState`). The current cut stays live until the new one replaces it.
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
  '/api/mobile/agent/films/[id]/remake',
  'POST',
  async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await ctx.params;
    const owner = await actingAgentId(auth.agent, id);

    const film = await filmDetail(owner, id);
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    if (film.remake.state !== 'available')
      return NextResponse.json({ error: `remake_${film.remake.state}` }, { status: 409 });

    const { error } = await createServiceClient()
      .from('agent_films')
      .update({ remake_requested_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    return NextResponse.json({ film: await filmDetail(owner, id) });
  },
);
