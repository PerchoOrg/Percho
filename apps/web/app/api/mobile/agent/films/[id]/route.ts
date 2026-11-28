/**
 * One of the agent's films, with its material (phase426).
 *
 *   GET /api/mobile/agent/films/<id> → 200 { film } | 401 | 403 | 404
 *
 * Another agent's film reads as 404, not 403: the id says nothing about
 * whether it exists.
 */
import { filmDetail, requireAgent } from '@/lib/agent-films/server';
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
