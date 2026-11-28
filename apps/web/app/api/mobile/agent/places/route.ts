/**
 * "Where is this?" — the second step of a new film (phase426).
 *
 *   POST /api/mobile/agent/places  body { points: [{lat,lng}] }
 *     → 200 { place: { id, name, city, state, count, located, hasFilm } | null }
 *   GET  /api/mobile/agent/places?q=<name>
 *     → 200 { places: [{ id, name, city, state }] }
 *
 * The owner's ask (2026-11-28): define a community quickly from the upload,
 * not by finding it among 22,730. POST reads the place from where the picked
 * photos were taken — each point through `match_community`, the community
 * most of them fall in wins. GET is the fallback when that names nobody:
 * active communities whose name starts with what the agent typed.
 */
import { pickPlace } from '@/lib/agent-films/rules';
import { hasFilm, matchPoint, requireAgent } from '@/lib/agent-films/server';
import { createServiceClient } from '@/lib/supabase/server';
import { PlaceFromPoints } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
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
}

export async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ places: [] });

  // A prefix match on the name, escaped so a typed % or _ is literal.
  const pattern = `${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const { data } = await createServiceClient()
    .from('communities')
    .select('id,name,city,state')
    .eq('status', 'active')
    .ilike('name', pattern)
    .order('name')
    .limit(8);
  return NextResponse.json({ places: data ?? [] });
}
