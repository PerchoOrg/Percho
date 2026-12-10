import { failed, readBody } from '@/lib/picks/http';
/**
 * POST /api/picks/<code>/seen — the page tells the agent's side what the
 * client did (phase888): opened the list, played a community's tour, opened a
 * home.
 *
 *   body { communityId?, watched?, homeId? } → 200 { ok: true } | 400 | 404 | 429
 */
import { tooMany } from '@/lib/picks/limit';
import { seen } from '@/lib/picks/server';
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
    return (await seen(code.data, body.data))
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('seen', err);
  }
}
