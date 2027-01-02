/**
 * An agent's Community Picks (phase888) — see `lib/picks/server.ts`.
 *
 *   GET  /api/mobile/agent/picks   → 200 { picks: PickListItem[] } | 401 | 403
 *   POST /api/mobile/agent/picks   body PicksToSend → 200 { saved, picks: PickDetail[] } | 400 | 401 | 403
 *
 * POST (phase893) keeps the saved picks and makes one list per client.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { listPicks, sendPicks } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { pickCreateSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const GET = timed('/api/mobile/agent/picks', 'GET', async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  try {
    return NextResponse.json({ picks: await listPicks(auth.agent.id) });
  } catch (err) {
    return failed('list', err);
  }
});

export const POST = timed('/api/mobile/agent/picks', 'POST', async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  const body = await readBody(req, pickCreateSchema);
  if ('response' in body) return body.response;
  try {
    return NextResponse.json(await sendPicks(auth.agent, auth.user.id, body.data));
  } catch (err) {
    return failed('create', err);
  }
});
