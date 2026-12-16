/**
 * POST /api/mobile/picks/claim — a signed-in buyer opened an agent's list in
 * the app (phase931; owner 「做b」): it is kept under their FROM YOUR AGENT. See
 * `claimPick` in `lib/picks/server.ts`.
 *
 *   body { code } → 200 { ok: true } | 400 | 401 | 404
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { claimPick } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { pickClaimSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export const POST = timed('/api/mobile/picks/claim', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  const body = await readBody(req, pickClaimSchema);
  if ('response' in body) return body.response;
  try {
    return (await claimPick(body.data.code, user.id))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('claim', err);
  }
});
