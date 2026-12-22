/**
 * The Community Picks sent to a signed-in buyer (phase912) — see
 * `picksForEmail` in `lib/picks/server.ts`.
 *
 *   GET /api/mobile/picks → 200 { picks: BuyerPick[] } | 401
 *
 * Found by the account's email — the lists the buyer followed with it on the
 * page their agent sent — and by the lists they opened in the app signed in
 * (phase931, `POST /api/mobile/picks/claim`).
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { failed } from '@/lib/picks/http';
import { picksForBuyer } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/picks', 'GET', async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  try {
    return NextResponse.json({ picks: await picksForBuyer(user.id, user.email) });
  } catch (err) {
    return failed('buyer', err);
  }
});
