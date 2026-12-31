/**
 * One of a buyer's conversations (phase1137) — see `lib/messages/server.ts`.
 *
 *   GET  → 200 { thread: BuyerThreadPage } | 401 | 404   (marks it read)
 *   POST body ThreadAct (block, unblock, report) → 200 { ok: true } | 400 | 401 | 404
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { actAsBuyer, buyerThread } from '@/lib/messages/server';
import { failed, readBody } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { threadActSchema } from '@/lib/zod/messages';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404 });
const UUID = /^[0-9a-f-]{36}$/i;
const rateLimited = rateLimiter(6);

export const GET = timed(
  '/api/mobile/messages/[id]',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const user = await mobileUser(req);
    if (!user) return unauthorized();
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    try {
      const thread = await buyerThread(user.id, id);
      return thread ? NextResponse.json({ thread }) : notFound();
    } catch (err) {
      return failed('message thread', err);
    }
  },
);

export const POST = timed(
  '/api/mobile/messages/[id]',
  'POST',
  async function POST(req: Request, { params }: Ctx) {
    const user = await mobileUser(req);
    if (!user) return unauthorized();
    if (rateLimited(user.id)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    const body = await readBody(req, threadActSchema);
    if ('response' in body) return body.response;
    try {
      return (await actAsBuyer(user, id, body.data)) ? NextResponse.json({ ok: true }) : notFound();
    } catch (err) {
      return failed('message act', err);
    }
  },
);
