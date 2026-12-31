/**
 * Which community an agent means by a name, a pin and a size (phase448).
 *
 *   POST /api/mobile/agent/places/area  body { name, lat, lng, size }
 *     → 200 { place: { id, name, city, state, hasFilm } | null }
 *
 * Owner 2026-11-29: 「不要期待别人会知道我们库里的名字 要根据他的输入以及地图上
 * 的标记和大小去匹配我们的社区」. The communities around the circle come from
 * `communities_in_area` with their overlap; `scoreArea` weighs that against
 * the typed name. Null means a place Percho does not have — the app then adds
 * it with the agent's circle as its outline.
 */
import { AREA_RADIUS_M, type AreaCandidate, scoreArea } from '@/lib/agent-films/rules';
import { hasFilm, requireAgent } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { PlaceFromArea } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/places/area',
  'POST',
  async function POST(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }
    const parsed = PlaceFromArea.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    const { name, lat, lng, size } = parsed.data;

    const { data, error } = await createServiceClient().rpc('communities_in_area', {
      p_lat: lat,
      p_lng: lng,
      p_radius_m: AREA_RADIUS_M[size],
    });
    if (error) {
      console.error('[mobile/agent/places/area]', error.code);
      return NextResponse.json({ error: 'lookup_failed' }, { status: 500 });
    }
    const rows = data ?? [];
    const best = scoreArea(name, rows as AreaCandidate[]);
    const place = best ? rows.find((r) => r.id === best.id) : null;
    if (!place) return NextResponse.json({ place: null });
    return NextResponse.json({
      place: {
        id: place.id,
        slug: place.slug,
        name: place.name,
        city: place.city,
        state: place.state,
        hasFilm: await hasFilm(place.id),
      },
    });
  },
);
