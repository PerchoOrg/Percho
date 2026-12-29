/**
 * POST /api/mobile/feed/ranked — the next cards for one buyer, chosen from the
 * whole catalogue (phase460; `docs/design/recommendation.md` §7).
 *
 *   body: { stage, listings, limit, kinds?, seen, hidden, profile, fixture? }
 *   → 200 { stage, offset: 0, limit, done, order, pool } | 400 | 500
 *
 * The pool endpoint (`GET /api/mobile/feed`) pages homes in a fixed order, so
 * at FMLS scale the home a buyer most wants could sit on page 250. This ranks
 * every home, neighbourhood and city film by the buyer's `Profile` with the
 * same table the phone re-deals by (`@percho/shared/recommend`) and returns
 * the best `limit` of each kind, in the deck's own order. `pool` is shaped as
 * the pool endpoint's is, so the phone parses it with the same code.
 *
 * Stateless: nothing about the buyer is stored; the profile arrives with the
 * request. Not cached: the answer is one buyer's. Read-only and unauthenticated
 * like the pool endpoint — the profile is what the buyer did, not who they are.
 */
import { type Catalogue, loadCatalogue } from '@/lib/feed/ranked/catalogue';
import { timed } from '@/lib/site-health/timed';
import { feedRankedBodySchema } from '@/lib/zod/feed-ranked';
import {
  type ItemFeatures,
  cityItem,
  cityUnitOf,
  communityItem,
  homeItem,
  rankCatalogue,
} from '@percho/shared/recommend';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

const HEADERS = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' };

export const POST = timed('/api/mobile/feed/ranked', 'POST', async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400, headers: HEADERS });
  }
  const parsed = feedRankedBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400, headers: HEADERS });
  }
  const body = parsed.data;
  const synthetic = body.fixture === 'synthetic' ? body.syntheticCount : undefined;
  const wantHomes =
    (body.listings || synthetic !== undefined) && (body.kinds?.includes('home') ?? true);

  let catalogue: Catalogue;
  try {
    catalogue = await loadCatalogue({
      stage: body.stage,
      homes: wantHomes,
      ...(synthetic !== undefined ? { synthetic } : {}),
    });
  } catch (err) {
    console.error('[feed/ranked] catalogue unavailable', err);
    return NextResponse.json({ error: 'catalogue_unavailable' }, { status: 500, headers: HEADERS });
  }

  const placeBySlug = new Map<string, ItemFeatures>();
  const items: ItemFeatures[] = [];
  for (const c of catalogue.communities) {
    const f = communityItem(c);
    placeBySlug.set(c.slug, f);
    items.push(f);
  }
  const filmed = catalogue.cities.filter((u) => u.glance);
  for (const u of filmed) items.push(cityItem(u));
  const homes = wantHomes ? catalogue.homes : [];
  for (const h of homes) {
    items.push(homeItem(h, h.communityId ? placeBySlug.get(h.communityId) : undefined));
  }

  const kinds = body.kinds ?? (wantHomes ? ['community', 'area', 'home'] : ['community', 'area']);
  const order = rankCatalogue(items, catalogue.cities.map(cityUnitOf), {
    profile: body.profile,
    seen: body.seen,
    hidden: body.hidden,
    limit: body.limit,
    kinds,
  });

  const pick = <T extends { id: string }>(
    rows: readonly T[],
    ids: readonly string[],
    idOf = (r: T) => r.id,
  ) => {
    const byId = new Map(rows.map((r) => [idOf(r), r]));
    return ids.flatMap((i) => {
      const row = byId.get(i);
      return row ? [row] : [];
    });
  };

  return NextResponse.json(
    {
      stage: body.stage,
      offset: 0,
      limit: body.limit,
      // Nothing left of any kind asked for: the buyer has seen it all.
      done: kinds.every((k) => order[k].length === 0),
      order,
      pool: {
        // Every filmed city, as the pool endpoint sends them: the phone reads
        // its geo units whole on every response.
        geoUnits: catalogue.cities,
        communities: pick(catalogue.communities, order.community),
        listings: pick(homes, order.home),
        // The metro areas on show, whole and unranked, as the pool endpoint
        // sends them on its first page (phase1461).
        ...(catalogue.areas.length > 0 ? { areas: catalogue.areas } : {}),
      },
    },
    { headers: HEADERS },
  );
});
