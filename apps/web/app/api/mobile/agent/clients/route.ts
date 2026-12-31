/**
 * An agent's clients (phase1137) — one row per person, with their messages
 * and the lists made for them; see `lib/messages/server.ts`.
 *
 *   GET → 200 { clients: Client[], picks: PickListItem[] } | 401 | 403
 */
import { requireAgent } from '@/lib/agent-films/server';
import { agentClients } from '@/lib/messages/server';
import { failed } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/agent/clients', 'GET', async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  try {
    return NextResponse.json(await agentClients(auth.agent.id));
  } catch (err) {
    return failed('clients', err);
  }
});
