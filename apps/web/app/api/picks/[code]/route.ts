/**
 * GET /api/picks/<code> — an agent's Community Picks as their client sees
 * them, for the app (phase919; owner: 「作为buyer from your agent picks 要in
 * app 查看 不要跳转到网页最好」). The same reading as `/p/<code>`: holding the
 * link is the right to see it, so no account is asked for.
 *
 *   → 200 { page: PickPage } | 404 | 429
 */
import { failed } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { pickPage } from '@/lib/picks/server';
import { pickCodeSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-read', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  try {
    const page = await pickPage(code.data);
    return page
      ? NextResponse.json({ page })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('read', err);
  }
}
