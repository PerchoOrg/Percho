/**
 * POST /api/mobile/picks/claim — a signed-in buyer opened an agent's list in
 * the app (phase931; owner 「做b」): it is kept under their FROM YOUR AGENT. See
 * `claimPick` in `lib/picks/server.ts`.
 *
 *   body { code, browser?, me? } → 200 { ok: true } | 400 | 401 | 404
 *   body { code, open: true } → 200 { ok: true, threadId } | 404
 *
 * `open` (phase1636): what the agent wrote to them before they had an account
 * is theirs to read; the conversation it is in now.
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { claimPick, openWaitingFor } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { pickClaimSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed('/api/mobile/picks/claim', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  const body = await readBody(req, pickClaimSchema);
  if ('response' in body) return body.response;
  try {
    const { code, browser, me, open } = body.data;
    if (open) {
      const threadId = await openWaitingFor(code, user);
      return threadId
        ? NextResponse.json({ ok: true, threadId })
        : NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    return (await claimPick(code, { user, browser, me }))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('claim', err);
  }
});
