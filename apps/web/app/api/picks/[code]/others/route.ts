/**
 * GET /api/picks/<code>/others — what the other people on a link have said by
 * now (phase1636; owner, 2026-12-31: 「互相也可以看到」), for a page come back to:
 * a phone keeps it open for days. The first reading is the page's own.
 *
 *   ?browser=<this browser's or app's own id>
 *   → 200 { others: PersonSaid[] } | 404 | 429
 */
import { failed } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { othersAt } from '@/lib/picks/server';
import { browserIdOf, visitorOf } from '@/lib/picks/visitor';
import { pickCodeSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-others', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  try {
    const browser = browserIdOf(new URL(req.url).searchParams.get('browser'));
    const others = await othersAt(code.data, await visitorOf(req, { browser }));
    return others
      ? NextResponse.json({ others })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('others', err);
  }
}
