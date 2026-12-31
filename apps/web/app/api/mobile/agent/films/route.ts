/**
 * An agent's films (phase426).
 *
 *   GET  /api/mobile/agent/films → 200 { films: FilmListItem[] }
 *   POST /api/mobile/agent/films body { communityId } | { newPlace: { name, lat, lng } }
 *     → 200 { filmId, created } | 400 | 401 | 403 | 500
 *
 * POST makes the film for a community — one per agent per community, so a
 * second ask for the same place returns the film already there. `newPlace`
 * is a community Percho does not have: it is added `inactive`, with the
 * agent as its creator, and only appears in the app once its film has been
 * watched and approved (owner 2026-11-28).
 */
import {
  AREA_RADIUS_M,
  type AreaCandidate,
  circleBoundary,
  sameName,
} from '@/lib/agent-films/rules';
import { listFilms, requireAgent } from '@/lib/agent-films/server';
import { platOutline } from '@/lib/communities/county-plats';
import { stateAt } from '@/lib/geo/state-at';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { slugify } from '@/lib/utils/slug';
import { FilmCreate } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const GET = timed('/api/mobile/agent/films', 'GET', async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  return NextResponse.json({
    films: await listFilms(auth.agent.id, auth.agent.super_admin),
  });
});

export const POST = timed('/api/mobile/agent/films', 'POST', async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = FilmCreate.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

  const db = createServiceClient();
  let communityId: string;

  if ('communityId' in parsed.data) {
    const { data } = await db
      .from('communities')
      .select('id')
      .eq('id', parsed.data.communityId)
      .eq('status', 'active')
      .maybeSingle();
    if (!data) return NextResponse.json({ error: 'place_not_found' }, { status: 404 });
    communityId = data.id;
  } else {
    const { name: typed, lat, lng, size } = parsed.data.newPlace;
    // The name as the agent typed it, spaces tidied. Not `cleanName`: that
    // is for county recorder strings, and upper-cases what it returns.
    const name = typed.replace(/\s+/g, ' ');
    // The place may be one Percho has, under that very name, beside the pin:
    // the phone adds a place when its own lookup fails or is slow (phase649 —
    // Waterside, Peachtree Corners, was added a second time).
    const same = await sameNamedNearby(db, name, lat, lng, AREA_RADIUS_M[size ?? 'medium']);
    if (same === 'failed') return NextResponse.json({ error: 'lookup_failed' }, { status: 500 });
    if (same) {
      communityId = same;
    } else {
      let state: string | null;
      try {
        state = await stateAt(lat, lng);
      } catch (err) {
        console.error('[mobile/agent/films] state', err instanceof Error ? err.message : err);
        return NextResponse.json({ error: 'lookup_failed' }, { status: 500 });
      }
      if (!state) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
      // The random tail keeps two agents' "Brookstone" apart until Percho
      // reviews them; the slug is renamed with the community if it goes live.
      const slug = `${slugify(name, { fallback: 'neighborhood' }).slice(0, 56)}-${Math.random().toString(36).slice(2, 8)}`;
      // Its outline: the county's recorded plat of that name near the pin when
      // there is one (phase449), else the agent's circle, else (an older build,
      // no size) none — a pin, as before phase448.
      const plat = await platOutline(name, { lat, lng });
      const outline = plat
        ? { boundary: plat.boundary, boundary_source: 'arcgis' }
        : size
          ? { boundary: circleBoundary(lat, lng, AREA_RADIUS_M[size]), boundary_source: 'manual' }
          : {};
      const { data, error } = await db
        .from('communities')
        .insert({
          name,
          slug,
          lat,
          lng,
          state,
          kind: 'subdivision',
          // So the next agent's photos taken there match it (phase448).
          ...outline,
          source: 'agent',
          status: 'inactive',
          created_by: auth.agent.id,
        })
        .select('id')
        .single();
      if (error || !data) {
        console.error('[mobile/agent/films] community insert failed', error?.code);
        return NextResponse.json({ error: 'save_failed' }, { status: 500 });
      }
      communityId = data.id;
    }
  }

  const { data: existing } = await db
    .from('agent_films')
    .select('id')
    .eq('agent_id', auth.agent.id)
    .eq('community_id', communityId)
    .maybeSingle();
  if (existing) return NextResponse.json({ filmId: existing.id, created: false });

  const { data: film, error } = await db
    .from('agent_films')
    // Percho's voice until the agent chooses theirs on this Spotlight (phase472).
    .insert({ agent_id: auth.agent.id, community_id: communityId })
    .select('id')
    .single();
  if (error || !film) {
    console.error('[mobile/agent/films] film insert failed', error?.code);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }
  return NextResponse.json({ filmId: film.id, created: true });
});

/**
 * The community near the pin already called what the agent typed — an active
 * one first, then the nearest — or null; 'failed' when the lookup did not run.
 */
async function sameNamedNearby(
  db: ReturnType<typeof createServiceClient>,
  name: string,
  lat: number,
  lng: number,
  radiusM: number,
): Promise<string | null | 'failed'> {
  const { data, error } = await db.rpc('communities_in_area', {
    p_lat: lat,
    p_lng: lng,
    p_radius_m: radiusM,
  });
  if (error) {
    console.error('[mobile/agent/films] area lookup failed', error.code);
    return 'failed';
  }
  // Nearest first, as the function returns them.
  const named = ((data ?? []) as AreaCandidate[]).filter((c) => sameName(name, c.name));
  if (named.length < 2) return named[0]?.id ?? null;
  const { data: active } = await db
    .from('communities')
    .select('id')
    .in(
      'id',
      named.map((c) => c.id),
    )
    .eq('status', 'active');
  const live = new Set((active ?? []).map((c) => c.id));
  return (named.find((c) => live.has(c.id)) ?? named[0])?.id ?? null;
}
