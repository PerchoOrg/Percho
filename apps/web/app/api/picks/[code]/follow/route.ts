import { failed, readBody } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/follow — the client follows an agent's Community
 * Picks by email (phase888; owner: 「也可以client自己订阅」): new homes in
 * budget there are mailed to them, at most once a day, by
 * `scripts/admin/notify-community-picks.ts`. No account.
 *
 *   body { email, website? } → 200 { ok: true } | 400 | 404 | 429
 */
import { tooMany } from '@/lib/picks/limit';
import { follow } from '@/lib/picks/server';
import { visitorOf } from '@/lib/picks/visitor';
import { pickCodeSchema, pickFollowSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-follow', 5))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, pickFollowSchema);
  if ('response' in body) return body.response;
  // A bot filled the field people do not see: answer as if done, keep nothing.
  if (body.data.website) return NextResponse.json({ ok: true });
  try {
    return (await follow(code.data, body.data.email, await visitorOf(req, body.data)))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('follow', err);
  }
}
