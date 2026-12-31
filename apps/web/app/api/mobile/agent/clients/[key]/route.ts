/**
 * One of an agent's clients (phase1137) — see `lib/messages/server.ts`. The key
 * is their conversation's id, or any of their lists' while there is none.
 *
 *   GET   → 200 ClientPage & { picks: PickListItem[] } | 401 | 403 | 404   (marks it read)
 *   POST  body AgentMessage → 200 as GET | 400 | 403 blocked | 404 | 429
 *   PATCH body { action: block | unblock | report | join, … } → 200 as GET | 400 | 404 | 409
 *
 * A client with no account can be written to (phase1172): the message waits
 * for them. 409: there is no account to block or report, or to join another
 * client's lists to.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { type Sent, actAsAgent, clientPage, sendAsAgent } from '@/lib/messages/server';
import { failed, readBody } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { agentMessageSchema, clientActSchema } from '@/lib/zod/messages';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

type Ctx = { params: Promise<{ key: string }> };
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404 });
const UUID = /^[0-9a-f-]{36}$/i;
const rateLimited = rateLimiter(20);

const refused = (result: Exclude<Sent, 'sent'>) =>
  NextResponse.json(
    { error: result },
    { status: result === 'blocked' ? 403 : result === 'no_thread' ? 409 : 404 },
  );

async function page(agentId: string, key: string) {
  const client = await clientPage(agentId, key);
  return client ? NextResponse.json(client) : notFound();
}

export const GET = timed(
  '/api/mobile/agent/clients/[key]',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { key } = await params;
    if (!UUID.test(key)) return notFound();
    try {
      return await page(auth.agent.id, key);
    } catch (err) {
      return failed('client', err);
    }
  },
);

export const POST = timed(
  '/api/mobile/agent/clients/[key]',
  'POST',
  async function POST(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    if (rateLimited(auth.agent.id)) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }
    const { key } = await params;
    if (!UUID.test(key)) return notFound();
    const body = await readBody(req, agentMessageSchema);
    if ('response' in body) return body.response;
    try {
      const result = await sendAsAgent(auth.agent, auth.user.id, key, body.data);
      return result === 'sent' ? await page(auth.agent.id, key) : refused(result);
    } catch (err) {
      return failed('client message', err);
    }
  },
);

export const PATCH = timed(
  '/api/mobile/agent/clients/[key]',
  'PATCH',
  async function PATCH(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { key } = await params;
    if (!UUID.test(key)) return notFound();
    const body = await readBody(req, clientActSchema);
    if ('response' in body) return body.response;
    try {
      const result = await actAsAgent(auth.agent.id, auth.user, key, body.data);
      return result === 'sent' ? await page(auth.agent.id, key) : refused(result);
    } catch (err) {
      return failed('client act', err);
    }
  },
);
