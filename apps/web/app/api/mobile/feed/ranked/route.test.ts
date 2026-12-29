import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import { syntheticHomes } from '@/lib/feed/ranked/synthetic-homes';
import { EMPTY_PROFILE } from '@percho/shared/recommend';
import { describe, expect, it, vi } from 'vitest';

const fixture = JSON.parse(
  readFileSync(
    join(__dirname, '../../../../../../mobile/lib/feed/fixtures/live-pool-2026-11-29.json'),
    'utf8',
  ),
) as { pool: { communities: PoolCommunityDTO[]; geoUnits: GeoUnitDTO[] } };

/** A metro area on show, as the pool endpoint sends it (phase1461). */
const AREA = {
  id: 'area:greater-atlanta-ga',
  level: 'area',
  name: 'Greater Atlanta',
  state: 'GA',
  centroid: { lat: 33.76, lng: -84.42 },
  areaSlug: 'greater-atlanta-ga',
  videoUrl: 'https://videodelivery.net/x/manifest/video.m3u8',
  glance: { place: { lead: 'Greater Atlanta', rest: '' }, cells: [] },
  communityCount: 0,
  sampleCommunityNames: [],
  stats: {},
} satisfies GeoUnitDTO;

const loadCatalogue = vi.fn(async (opts: { homes: boolean; synthetic?: number }) => ({
  communities: fixture.pool.communities,
  cities: fixture.pool.geoUnits,
  areas: [AREA],
  homes:
    opts.synthetic !== undefined
      ? syntheticHomes(opts.synthetic, fixture.pool.communities, fixture.pool.geoUnits)
      : [],
}));
vi.mock('@/lib/feed/ranked/catalogue', () => ({ loadCatalogue }));

const { POST } = await import('./route');

const post = (body: unknown) =>
  POST(
    new Request('http://test/api/mobile/feed/ranked', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

describe('POST /api/mobile/feed/ranked', () => {
  it('refuses a body that is not JSON, or not a profile', async () => {
    expect((await post('{nope')).status).toBe(400);
    expect((await post({ profile: { units: 'x' } })).status).toBe(400);
  });

  it('refuses an oversized profile rather than scoring it', async () => {
    const weights = Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`id-${i}`, 1]));
    expect((await post({ profile: { ...EMPTY_PROFILE, weights } })).status).toBe(400);
  });

  it('without homes: neighbourhoods and city films only, every city in geoUnits', async () => {
    const res = await post({ stage: 4, listings: false, profile: EMPTY_PROFILE });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body.pool.listings).toEqual([]);
    expect(body.order.home).toEqual([]);
    expect(body.pool.communities.length).toBe(12);
    expect(body.pool.geoUnits.length).toBe(fixture.pool.geoUnits.length);
    // An area is carried through whole: no city among the units, no item of the order.
    expect(body.pool.areas).toEqual([AREA]);
    expect(body.pool.geoUnits.map((u: { id: string }) => u.id)).not.toContain(AREA.id);
    expect(JSON.stringify(body.order)).not.toContain(AREA.id);
    expect(loadCatalogue).toHaveBeenLastCalledWith({ stage: 4, homes: false });
  });

  it('with synthetic homes: a ranked page, cards in the order given', async () => {
    const res = await post({
      stage: 4,
      listings: false,
      fixture: 'synthetic',
      limit: 12,
      profile: EMPTY_PROFILE,
    });
    const body = await res.json();
    expect(body.order.home).toHaveLength(12);
    expect(body.pool.listings.map((l: { id: string }) => l.id)).toEqual(body.order.home);
    expect(body.done).toBe(false);
  });

  it('never returns what the buyer has seen', async () => {
    const first = await (
      await post({ stage: 4, fixture: 'synthetic', syntheticCount: 200, profile: EMPTY_PROFILE })
    ).json();
    const seen = [...first.order.home, ...first.order.community];
    const next = await (
      await post({
        stage: 4,
        fixture: 'synthetic',
        syntheticCount: 200,
        seen,
        profile: EMPTY_PROFILE,
      })
    ).json();
    for (const id of seen) {
      expect(next.order.home).not.toContain(id);
      expect(next.order.community).not.toContain(id);
    }
  });
});
