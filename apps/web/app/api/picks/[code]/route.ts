/**
 * GET /api/picks/<code> — an agent's Community Picks as their client sees
 * them, for the app (phase919; owner: 「作为buyer from your agent picks 要in
 * app 查看 不要跳转到网页最好」). The same reading as `/p/<code>`: holding the
 * link is the right to see it, so no account is asked for.
 *
 *   ?browser=<the app's own id>&me=<the browser its link was handed on from>
 *   → 200 { page: PickPage, mine?: { id, draft } } | 404 | 429
 *
 * The page is this person's (phase1636): their own list behind the link, and
 * what the others on it said, apart (`others`).
 *
 * `mine` when the bearer token is the agent's who made the list: the app then
 * shows it as a preview and records nothing (phase1122).
 */
import { placeFacts } from '@/lib/picks/facts';
import { failed } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { ownPick, pickPage } from '@/lib/picks/server';
import { placeSubtitles } from '@/lib/picks/subtitles';
import { browserIdOf, visitorOf } from '@/lib/picks/visitor';
import { pickCodeSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = pickCodeSchema.safeParse((await params).code);
  if (!code.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-read', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  try {
    const asked = new URL(req.url).searchParams;
    const visitor = await visitorOf(req, {
      browser: browserIdOf(asked.get('browser')),
      me: browserIdOf(asked.get('me')),
    });
    const page = await pickPage(code.data, visitor);
    if (!page) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const mine = visitor.user ? await ownPick(code.data, visitor.user.id) : null;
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
