/**
 * POST /api/picks/<code>/who — a person says who they are at a link (phase1636;
 * owner, 2026-12-31: 「每个人可以自己打开之后 去 claim 自己的名字」): one of the names
 * the agent typed, or their own. From then on the link opens their list, on
 * this browser and with the account the app sends.
 *
 *   body { id, browser? } | { name, browser? }
 *   → 200 { ok: true } | 400 | 404 | 409 { error: 'taken' } | 429
 *
 * 409: another account is connected under that name.
 */
import { failed, readBody } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { sayWho } from '@/lib/picks/server';
import { browserCookie, visitorOf } from '@/lib/picks/visitor';
import { pickCodeSchema, pickWhoSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-who', 20))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, pickWhoSchema);
  if ('response' in body) return body.response;
  const { id, name, browser } = body.data;
  const visitor = await visitorOf(req, { browser });
  if (!visitor.browser && !visitor.user)
    return NextResponse.json({ error: 'nobody' }, { status: 400 });
  try {
    const did = await sayWho(code.data, visitor, id ? { id } : { name: name ?? '' });
    if (did !== 'ok')
      return NextResponse.json({ error: did }, { status: did === 'taken' ? 409 : 404 });
    const res = NextResponse.json({ ok: true });
    if (visitor.browser) res.cookies.set(browserCookie(visitor.browser));
    return res;
  } catch (err) {
    return failed('who', err);
  }
}
