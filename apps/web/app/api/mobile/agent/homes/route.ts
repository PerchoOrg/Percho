/**
 * Every home an agent may send (phase1179) — see `lib/messages/homes.ts`.
 *
 *   GET → 200 { homes: ClientHome[] } | 401 | 403
 *
 * As `/api/mobile/agent/clients/[key]/homes?all=1`, for a conversation that is
 * not with a client of theirs: no list and no heart to mark the homes by.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { homesToSearch } from '@/lib/messages/homes';
import { failed } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/agent/homes', 'GET', async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  try {
    return NextResponse.json({ homes: await homesToSearch([]) });
  } catch (err) {
    return failed('agent homes', err);
  }
});
