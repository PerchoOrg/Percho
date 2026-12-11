/**
 * The Community Picks sent to a signed-in buyer (phase912) — see
 * `picksForEmail` in `lib/picks/server.ts`.
 *
 *   GET /api/mobile/picks → 200 { picks: BuyerPick[] } | 401
 *
 * Found by the account's email: the lists the buyer followed with it on the
 * page their agent sent. An account without an email has none.
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { failed } from '@/lib/picks/http';
import { picksForEmail } from '@/lib/picks/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  if (!user.email) return NextResponse.json({ picks: [] });
  try {
    return NextResponse.json({ picks: await picksForEmail(user.email) });
  } catch (err) {
    return failed('buyer', err);
  }
}
