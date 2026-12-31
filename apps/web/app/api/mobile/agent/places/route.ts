/**
 * "Where is this?" — the second step of a new film (phase426).
 *
 *   POST /api/mobile/agent/places  body { points: [{lat,lng}] }
 *     → 200 { place: { id, name, city, state, count, located, hasFilm } | null }
 *
 * The owner's ask (2026-11-28): define a community quickly from the upload,
 * not by finding it among 22,730. POST reads the place from where the picked
 * photos were taken — each point through `match_community`, the community
 * most of them fall in wins. When that names nobody, the agent types a name,
 * pins it and sizes it, and `places/area` matches that (phase448; the prefix
 * search on our names that was here asked agents to know them).
 */
import { pickPlace } from '@/lib/agent-films/rules';
import { hasFilm, matchPoint, requireAgent } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { PlaceFromPoints } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed('/api/mobile/agent/places', 'POST', async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = PlaceFromPoints.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

  const matched = await Promise.all(parsed.data.points.map((p) => matchPoint(p.lat, p.lng)));
  const vote = pickPlace(matched.map((m) => ({ communityId: m?.id ?? null })));
  const place = vote ? matched.find((m) => m?.id === vote.communityId) : null;
  if (!vote || !place) return NextResponse.json({ place: null });

  return NextResponse.json({
    place: { ...place, count: vote.count, located: vote.located, hasFilm: await hasFilm(place.id) },
  });
});
