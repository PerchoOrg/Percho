/**
 * An agent's Community Picks (phase888) — see `lib/picks/server.ts`.
 *
 *   GET  /api/mobile/agent/picks   → 200 { picks: PickListItem[] } | 401 | 403
 *   POST /api/mobile/agent/picks   body PickCreate → 200 { pick: PickDetail } | 400 | 401 | 403
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { createPick, listPicks } from '@/lib/picks/server';
import { pickCreateSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  try {
    return NextResponse.json({ picks: await listPicks(auth.agent.id) });
  } catch (err) {
    return failed('list', err);
  }
}

export async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  const body = await readBody(req, pickCreateSchema);
  if ('response' in body) return body.response;
  try {
    return NextResponse.json({ pick: await createPick(auth.agent.id, body.data) });
  } catch (err) {
    return failed('create', err);
  }
}
