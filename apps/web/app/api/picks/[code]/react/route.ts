import { failed, readBody } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/react — the client's heart, pass or note on one
 * community of an agent's Community Picks (phase888). No account: holding the
 * link is the right to answer it, as `/p/<code>` shows it.
 *
 *   body { communityId, verdict?: 'like'|'maybe'|'pass'|null, note?: string|null,
 *          passReason?: 'far'|'old'|'price'|'style'|'other'|null }
 *   → 200 { ok: true } | 400 | 404 | 409 { error: 'who' } | 429
 *
 * The answer goes on this person's own list (phase1636). 409: the link is
 * somebody else's, or offers names, and they have not said who they are
 * (`who` beside this route).
 */
import { tooMany } from '@/lib/picks/limit';
import { react } from '@/lib/picks/server';
import { visitorOf } from '@/lib/picks/visitor';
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
    const did = await react(
      code.data,
      communityId,
      { verdict, note, passReason },
      await visitorOf(req, { browser }),
    );
    return did === 'ok'
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: did }, { status: did === 'who' ? 409 : 404 });
  } catch (err) {
    return failed('react', err);
  }
}
