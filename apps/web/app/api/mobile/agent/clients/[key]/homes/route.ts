/**
 * The homes an agent is offered to send a client (phase1172) — see
 * `lib/messages/homes.ts`.
 *
 *   GET → 200 { homes: MessageHome[], liked: boolean } | 401 | 403 | 404
 *
 * For sale where the client put a heart; `liked` false when they have put none
 * and the homes are from every community of their lists.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { homesForClient } from '@/lib/messages/homes';
import { clientLists } from '@/lib/messages/server';
import { failed } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ key: string }> };
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404 });
const UUID = /^[0-9a-f-]{36}$/i;

export const GET = timed(
  '/api/mobile/agent/clients/[key]/homes',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { key } = await params;
    if (!UUID.test(key)) return notFound();
    try {
      const lists = await clientLists(auth.agent.id, key);
      return lists ? NextResponse.json(await homesForClient(lists)) : notFound();
    } catch (err) {
      return failed('client homes', err);
    }
  },
);
