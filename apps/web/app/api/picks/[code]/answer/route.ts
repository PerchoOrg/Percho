import { failed } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/answer — the client sends their answers to the agent
 * (phase1063). Each answer was saved as it was given; this marks the moment
 * and tells the agent at once (phase1636): one email and a push for a send
 * that says something new, none for the same press again.
 *
 *   body { browser?, name? }
 *   → 200 { ok: true } | 403 { error: 'blocked' } | 404 | 409 { error: 'who' | 'name' } | 429
 *
 * 409 `name`: they have not said who they are; sent again with the name.
 */
import { tooMany } from '@/lib/picks/limit';
import { answered } from '@/lib/picks/server';
import { visitorOf } from '@/lib/picks/visitor';
import { pickBrowserSchema, pickCodeSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-answer', 6))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  // The send needs no body; one that names its browser is read (phase1071).
  const body = pickBrowserSchema.safeParse(await req.json().catch(() => null));
  try {
    const { browser, name } = body.success ? body.data : {};
    const did = await answered(code.data, await visitorOf(req, { browser }), name);
    return did === 'ok'
      ? NextResponse.json({ ok: true })
      : NextResponse.json(
          { error: did },
          { status: did === 'not_found' ? 404 : did === 'blocked' ? 403 : 409 },
        );
  } catch (err) {
    return failed('answer', err);
  }
}
