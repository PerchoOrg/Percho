/**
 * Ranking a whole catalogue at FMLS scale (phase460): today's 21 filmed
 * neighbourhoods and 8 city films (the phone's fixture of 2026-11-29) and
 * 10,000 synthetic homes standing on them.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import type { PoolListingDTO } from '@/lib/feed/listing-gate';
import {
  EMPTY_PROFILE,
  type ItemFeatures,
  type Profile,
  cityItem,
  cityUnitOf,
  communityItem,
  homeItem,
  rankCatalogue,
} from '@percho/shared/recommend';
import { describe, expect, it } from 'vitest';
import { isSynthetic, syntheticHomes } from './synthetic-homes';

const fixture = JSON.parse(
  readFileSync(
    join(__dirname, '../../../../mobile/lib/feed/fixtures/live-pool-2026-11-29.json'),
    'utf8',
  ),
) as { pool: { communities: PoolCommunityDTO[]; geoUnits: GeoUnitDTO[] } };
const communities = fixture.pool.communities;
const cities = fixture.pool.geoUnits;
const homes = syntheticHomes(10_000, communities, cities);

function catalogue(extra: readonly PoolListingDTO[] = []) {
  const bySlug = new Map<string, ItemFeatures>();
  const items: ItemFeatures[] = [];
  for (const c of communities) {
    const f = communityItem(c);
    bySlug.set(c.slug, f);
    items.push(f);
  }
  for (const u of cities) items.push(cityItem(u));
  for (const h of [...homes, ...extra]) {
    items.push(homeItem(h, h.communityId ? bySlug.get(h.communityId) : undefined));
  }
  return { items, units: cities.map(cityUnitOf) };
}
const { items, units } = catalogue();
const byId = new Map(homes.map((h) => [h.id, h]));
const page = (
  profile: Profile,
  opts: { seen?: string[]; hidden?: string[]; limit?: number } = {},
) =>
  rankCatalogue(items, units, {
    profile,
    seen: opts.seen ?? [],
    hidden: opts.hidden ?? [],
    limit: opts.limit ?? 12,
    kinds: ['home', 'community', 'area'],
  });

const windward = communities.find((c) => c.name === 'Windward') as PoolCommunityDTO;
const likesWindward: Profile = {
  ...EMPTY_PROFILE,
  units: { [windward.geoUnitId as string]: { right: 1, left: 0 } },
  weights: { [windward.id]: 1 },
  likedPlaces: [windward.id],
};

describe('synthetic homes', () => {
  it('are made the same way every time, and say what they are', () => {
    expect(syntheticHomes(50, communities, cities)).toEqual(
      syntheticHomes(50, communities, cities),
    );
    for (const h of homes.slice(0, 200)) {
      expect(isSynthetic(h.id)).toBe(true);
      expect(h.address).toMatch(/^Test home \d+$/);
      expect(h.description?.[0]).toMatch(/Not a real listing/);
      expect(h.price).toBeGreaterThan(0);
      expect(h.heroUrl).toMatch(/^https:\/\//);
    }
  });

  it("are in their neighbourhood's own city", () => {
    for (const h of homes.filter((x) => x.communityId).slice(0, 500)) {
      const c = communities.find((x) => x.slug === h.communityId) as PoolCommunityDTO;
      expect(h.geoUnitId).toBe(c.geoUnitId);
      expect(h.city).toBe(cities.find((u) => u.id === c.geoUnitId)?.name);
    }
  });

  it('spread over every filmed city, most inside a neighbourhood', () => {
    expect(new Set(homes.map((h) => h.geoUnitId)).size).toBe(cities.length);
    const inside = homes.filter((h) => h.communityId).length / homes.length;
    expect(inside).toBeGreaterThan(0.5);
    expect(inside).toBeLessThan(0.7);
  });
});

describe('rankCatalogue over 10,000 homes', () => {
  it('ranks a page in well under a second', () => {
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) page(likesWindward);
    expect((performance.now() - t0) / 5).toBeLessThan(400);
  });

  it('opens a new buyer on homes from all over, not the first rows', () => {
    const first = page(EMPTY_PROFILE).home.map((id) => byId.get(id) as PoolListingDTO);
    expect(first).toHaveLength(12);
    expect(new Set(first.map((h) => h.geoUnitId)).size).toBeGreaterThanOrEqual(6);
    // Not the catalogue's own order.
    expect(first.map((h) => h.id)).not.toEqual(homes.slice(0, 12).map((h) => h.id));
  });

  it("puts a liked neighbourhood's homes first, and still explores", () => {
    const first = page(likesWindward).home.map((id) => byId.get(id) as PoolListingDTO);
    const inWindward = first.filter((h) => h.communityId === windward.slug).length;
    expect(inWindward).toBeGreaterThanOrEqual(5);
    // Explore and near slots: homes from cities the buyer has said nothing about.
    const elsewhere = first.filter((h) => h.geoUnitId !== windward.geoUnitId).length;
    expect(elsewhere).toBeGreaterThanOrEqual(3);
    // And the explore slots really explore: away from the liked price too.
    const wwPrice = 910_000;
    const away = first.filter(
      (h) =>
        h.geoUnitId !== windward.geoUnitId &&
        Math.abs(Math.log((h.price as number) / wwPrice)) > 0.35,
    ).length;
    expect(away).toBeGreaterThanOrEqual(2);
  });

  it('explores away from the taste on a second page too, when the first covered much', () => {
    const cold = page(EMPTY_PROFILE).home;
    const next = page(likesWindward, { seen: cold }).home.map(
      (id) => byId.get(id) as PoolListingDTO,
    );
    const away = next.filter(
      (h) =>
        h.geoUnitId !== windward.geoUnitId &&
        Math.abs(Math.log((h.price as number) / 910_000)) > 0.35,
    ).length;
    expect(away).toBeGreaterThanOrEqual(2);
  });

  it('deals the best fit first wherever it sits — the 10,001st home', () => {
    // Three liked homes in one neighbourhood, close in price, describe a
    // taste; the one home that sits at its middle is appended after all 10,000.
    const pool = homes
      .filter((h) => h.communityId === windward.slug)
      .sort((x, y) => (x.price as number) - (y.price as number));
    const mid = Math.floor(pool.length / 2);
    const liked = [pool[mid - 4], pool[mid], pool[mid + 4]] as PoolListingDTO[];
    const median = (k: 'price' | 'beds' | 'sqft') =>
      [...liked.map((h) => h[k] as number)].sort((x, y) => x - y)[1] as number;
    const twin: PoolListingDTO = {
      ...(liked[1] as PoolListingDTO),
      id: 'synthetic-10001',
      slug: 'synthetic-10001',
      address: 'Test home 10001',
      price: median('price'),
      beds: median('beds'),
      sqft: median('sqft'),
    };
    const { items: withTwin } = catalogue([twin]);
    const profile: Profile = {
      ...EMPTY_PROFILE,
      weights: Object.fromEntries(liked.map((h) => [h.id, 1])),
      units: Object.fromEntries(liked.map((h) => [h.geoUnitId as string, { right: 1, left: 0 }])),
    };
    const order = rankCatalogue(withTwin, units, {
      profile,
      seen: liked.map((h) => h.id),
      hidden: [],
      limit: 12,
      kinds: ['home'],
    });
    expect(order.home.slice(0, 3)).toContain('synthetic-10001');
    // And the catalogue's own order had nothing to do with it.
    expect(order.home.indexOf('synthetic-10001')).toBeLessThan(3);
  });

  it('never deals what was seen or hidden, nor a turned-down neighbourhood', () => {
    const first = page(likesWindward).home;
    const hidden = first.slice(0, 3);
    const seen = first.slice(3, 6);
    const next = page(likesWindward, { hidden, seen }).home;
    for (const id of [...hidden, ...seen]) expect(next).not.toContain(id);
    const down = page({ ...likesWindward, downPlaces: [windward.id] });
    expect(down.community).not.toContain(windward.id);
    const downHomes = down.home.filter((id) => byId.get(id)?.communityId === windward.slug);
    expect(downHomes.length).toBe(0);
  });

  it('reaches every home: paging by what was seen walks the whole catalogue', () => {
    const small = syntheticHomes(300, communities, cities);
    const { items: few } = (() => {
      const bySlug = new Map(communities.map((c) => [c.slug, communityItem(c)]));
      return {
        items: small.map((h) => homeItem(h, h.communityId ? bySlug.get(h.communityId) : undefined)),
      };
    })();
    const seen: string[] = [];
    for (let i = 0; i < 40 && seen.length < small.length; i++) {
      const next = rankCatalogue(few, units, {
        profile: likesWindward,
        seen,
        hidden: [],
        limit: 12,
        kinds: ['home'],
      }).home;
      if (next.length === 0) break;
      seen.push(...next);
    }
    expect(new Set(seen).size).toBe(small.length);
  });

  it('a budget answer moves the page to that price', () => {
    const budget: Profile = {
      ...EMPTY_PROFILE,
      answers: [{ chosen: { place: { field: 'priceNear', value: 1_200_000 } }, value: 1_200_000 }],
    };
    const prices = page(budget).home.map((id) => byId.get(id)?.price as number);
    const near = prices.filter((p) => Math.abs(Math.log(p / 1_200_000)) < 0.25).length;
    expect(near).toBeGreaterThanOrEqual(6);
  });
});
