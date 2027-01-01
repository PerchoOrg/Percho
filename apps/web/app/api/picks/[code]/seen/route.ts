import { failed, readBody } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/seen — the page tells the agent's side what the
 * client did (phase888): opened the list, played a community's tour, opened a
 * home.
 *
 *   body { communityId?, watched?, homeId?, browser?, me? } → 200 { ok: true } | 400 | 404 | 429
 *
 * A page's opening also keeps its browser's id in a cookie (`lib/picks/visitor.ts`).
 */
import { tooMany } from '@/lib/picks/limit';
import { seen } from '@/lib/picks/server';
import { browserCookie, visitorOf } from '@/lib/picks/visitor';
import { pickCodeSchema, pickSeenSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-seen', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, pickSeenSchema);
  if ('response' in body) return body.response;
  try {
    if (!(await seen(code.data, body.data, await visitorOf(req, body.data))))
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const res = NextResponse.json({ ok: true });
    if (!body.data.communityId && body.data.browser)
      res.cookies.set(browserCookie(body.data.browser));
    return res;
  } catch (err) {
    return failed('seen', err);
  }
}
