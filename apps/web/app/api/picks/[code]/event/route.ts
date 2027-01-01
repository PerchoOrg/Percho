import { failed, readBody } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/event — what only the page can tell of a client's
 * visit (phase1063): how far a tour was watched, the map of the picks opened,
 * a community's homes opened. The answers themselves are `react` and `seen`.
 *
 *   body { kind: 'watch', placeId, pct: 25|50|90 } | { kind: 'map', placeId? }
 *        | { kind: 'homes', placeId }
 *   → 200 { ok: true } | 400 | 404 | 429
 */
import { tooMany } from '@/lib/picks/limit';
import { noted } from '@/lib/picks/server';
import { visitorOf } from '@/lib/picks/visitor';
import { pickCodeSchema, pickEventSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-event', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, pickEventSchema);
  if ('response' in body) return body.response;
  try {
    return (await noted(code.data, body.data, await visitorOf(req, body.data)))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('event', err);
  }
}
