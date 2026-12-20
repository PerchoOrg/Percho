import { failed, readBody } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/react — the client's heart, pass or note on one
 * community of an agent's Community Picks (phase888). No account: holding the
 * link is the right to answer it, as `/p/<code>` shows it.
 *
 *   body { communityId, verdict?: 'like'|'maybe'|'pass'|null, note?: string|null,
 *          passReason?: 'far'|'old'|'price'|'style'|'other'|null }
 *   → 200 { ok: true } | 400 | 404 | 429
 */
import { tooMany } from '@/lib/picks/limit';
import { react } from '@/lib/picks/server';
import { pickCodeSchema, pickReactSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-react', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, pickReactSchema);
  if ('response' in body) return body.response;
  try {
    const { communityId, verdict, note, passReason, browser } = body.data;
    return (await react(code.data, communityId, { verdict, note, passReason }, browser))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('react', err);
  }
}
