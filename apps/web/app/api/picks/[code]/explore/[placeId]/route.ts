/**
 * GET /api/picks/<code>/explore/<placeId> — the Highlights, Map and Tools of
 * one place of a list (phase923), read when the client first opens one of
 * them under its card, so the page itself stays as quick as it was.
 *
 *   ?lang=zh   its kinds and links in the page's language (phase1134)
 *   → 200 PickExplore | 404 | 429 | 500
 *
 * Only a place the open list holds is answered: the link is the right to see it.
 */
import { failed } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { sayExplore } from '@/lib/picks/say';
import { placeExplore } from '@/lib/picks/server';
import { pickExploreParamsSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** A city's id reaches here as "city:x" or, encoded, "city%3Ax". */
const decoded = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ code: string; placeId: string }> },
) {
  const raw = await params;
  const parsed = pickExploreParamsSchema.safeParse({
    code: raw.code,
    placeId: decoded(raw.placeId),
    lang: new URL(req.url).searchParams.get('lang'),
  });
  if (!parsed.success) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (tooMany(req, 'picks-explore', 60))
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  try {
    const explore = await placeExplore(parsed.data.code, parsed.data.placeId);
    if (!explore) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    // The same for everyone who holds the link, and it changes when a film does.
    return NextResponse.json(sayExplore(explore, parsed.data.lang), {
      headers: { 'Cache-Control': 'private, max-age=300' },
    });
  } catch (err) {
    return failed('explore', err);
  }
}
