/**
 * A buyer's messages with agents (phase1137) — see `lib/messages/server.ts`.
 *
 *   GET  /api/mobile/messages → 200 { threads: BuyerThread[] } | 401
 *   POST /api/mobile/messages body BuyerMessage → 200 { thread: BuyerThreadPage }
 *        | 400 | 401 | 403 blocked, own | 404 | 429
 *
 * POST starts the conversation with that agent, or goes on with it. The id is
 * made on the phone: sent again after a lost answer, it is the same message.
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { buyerThread, buyerThreads, sendAsBuyer } from '@/lib/messages/server';
import { failed, readBody } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { buyerMessageSchema } from '@/lib/zod/messages';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const rateLimited = rateLimiter(20);

export const GET = timed('/api/mobile/messages', 'GET', async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  try {
    return NextResponse.json({ threads: await buyerThreads(user.id) });
  } catch (err) {
    return failed('messages', err);
  }
});

export const POST = timed('/api/mobile/messages', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  if (rateLimited(user.id)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, buyerMessageSchema);
  if ('response' in body) return body.response;
  try {
    const { result, threadId } = await sendAsBuyer(user, body.data);
    if (result !== 'sent' || !threadId) {
      return NextResponse.json(
        { error: result },
        { status: result === 'blocked' || result === 'own' ? 403 : 404 },
      );
    }
    return NextResponse.json({ thread: await buyerThread(user.id, threadId) });
  } catch (err) {
    return failed('message send', err);
  }
});
