/**
 * GET /api/picks/<code> — an agent's Community Picks as their client sees
 * them, for the app (phase919; owner: 「作为buyer from your agent picks 要in
 * app 查看 不要跳转到网页最好」). The same reading as `/p/<code>`: holding the
 * link is the right to see it, so no account is asked for.
 *
 *   → 200 { page: PickPage, mine?: { id, draft } } | 404 | 429
 *
 * `mine` when the bearer token is the agent's who made the list: the app then
 * shows it as a preview and records nothing (phase1122).
 */
import { mobileUser } from '@/lib/agent-films/server';
import { placeFacts } from '@/lib/picks/facts';
import { failed } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { ownPick, pickPage } from '@/lib/picks/server';
import { placeSubtitles } from '@/lib/picks/subtitles';
import { pickCodeSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-read', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  try {
    const [page, user] = await Promise.all([pickPage(code.data), mobileUser(req)]);
    if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const mine = user ? await ownPick(code.data, user.id) : null;
    if (page.closed) return NextResponse.json({ page, ...(mine ? { mine } : {}) });
    const [subtitles, facts] = await Promise.all([
      placeSubtitles(page.places, page.lang),
      placeFacts(page.places, page.lang),
    ]);
    const places = page.places.map((p) => ({
      ...p,
      subtitles: subtitles.get(p.id) ?? [],
      placeFacts: facts.get(p.id) ?? null,
    }));
    return NextResponse.json({ page: { ...page, places }, ...(mine ? { mine } : {}) });
  } catch (err) {
    return failed('read', err);
  }
}
