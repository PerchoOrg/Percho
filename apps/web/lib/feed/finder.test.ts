import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import { findCommunities } from '@/lib/feed/finder';
import { finderQuerySchema } from '@/lib/zod/finder';
import {
  type FinderFilters,
  type FinderKind,
  NO_FILTERS,
  areaKey,
  finderQuery,
} from '@percho/shared/finder';
import { ATLANTA_AREA } from '@percho/shared/regions';
import { describe, expect, it } from 'vitest';

function place(id: string, city: string, over: Partial<PoolCommunityDTO> = {}): PoolCommunityDTO {
  return {
    id,
    slug: id,
    name: id,
    city,
    state: 'GA',
    heroUrl: 'https://example.org/a.jpg',
    ...over,
  };
}

const facts = {
  sales: 40,
  since: '2024-12',
  kinds: ['house' as const],
  built: { lo: 1998, mid: 2004, hi: 2010 },
  amenities: ['pool' as const, 'tennis' as const],
};

const POOL = [
  place('avensong', 'Milton', {
    homeFacts: { ...facts, kinds: ['townhome', 'house'] },
    priceRange: { lo: 386_000, mid: 470_000, hi: 559_000, basis: 'sold', count: 38 },
  }),
  place('windward', 'Alpharetta', {
    homeFacts: { ...facts, amenities: ['pool', 'tennis', 'lake'] },
    priceRange: { lo: 690_000, mid: 900_000, hi: 1_900_000, basis: 'sold', count: 129 },
  }),
  // No sales counted: found by where it is, by nothing that asks for figures.
  place('fripp', 'Fripp Island'),
];

/** The request as the phone makes it, read back as the route reads it. */
function asked(filters: FinderFilters, kind: FinderKind = 'all') {
  const parsed = finderQuerySchema.parse(
    Object.fromEntries(new URLSearchParams(`${finderQuery(filters, kind)}&stage=4`)),
  );
  const { stage: _stage, kind: readKind, ...read } = parsed;
  return findCommunities(POOL, read, readKind);
}

describe('the finder on the server', () => {
  it('finds by the price range, the kind of home and what is shared', () => {
    expect(asked({ ...NO_FILTERS, price: ['under500'] })).toEqual(['avensong']);
    expect(asked({ ...NO_FILTERS, price: ['to750'] })).toEqual(['avensong', 'windward']);
    expect(asked({ ...NO_FILTERS, kinds: ['townhome'] })).toEqual(['avensong']);
    expect(asked(NO_FILTERS, 'lake')).toEqual(['windward']);
    expect(asked({ ...NO_FILTERS, where: ['Fripp Island', 'Milton'] })).toEqual([
      'avensong',
      'fripp',
    ]);
    expect(asked({ ...NO_FILTERS, amenities: ['pool'], built: ['mid'] })).toEqual([]);
  });

  it('reads a city with its state, and a metro area whose name has a comma (phase1602)', () => {
    expect(asked({ ...NO_FILTERS, where: ['Milton|GA'] })).toEqual(['avensong']);
    expect(asked({ ...NO_FILTERS, where: ['Milton|WA'] })).toEqual([]);
    expect(
      asked({ ...NO_FILTERS, where: ['Washington, D.C. Area|washington-dc', 'Milton|GA'] }),
    ).toEqual(['avensong']);
  });

  it('finds every community of Greater Atlanta by its metro area (phase1602)', () => {
    const pool = [
      place('avensong', 'Milton', { lat: 34.12, lng: -84.27 }),
      place('fripp', 'Fripp Island', { lat: 32.32, lng: -80.47 }),
    ];
    const where = [areaKey('Greater Atlanta', ATLANTA_AREA)];
    const read = finderQuerySchema.parse(
      Object.fromEntries(new URLSearchParams(finderQuery({ ...NO_FILTERS, where }, 'all'))),
    );
    expect(findCommunities(pool, read, read.kind)).toEqual(['avensong']);
  });

  it('reads a request with nothing chosen as no conditions', () => {
    const parsed = finderQuerySchema.parse({});
    expect(parsed).toEqual({ ...NO_FILTERS, stage: 0, kind: 'all' });
    expect(finderQuery(NO_FILTERS, 'all')).toBe('');
  });

  it('says the same conditions the same way whatever order they were chosen in', () => {
    expect(
      finderQuery({ ...NO_FILTERS, where: ['Suwanee', 'Johns Creek'], grade: 1 }, 'golf'),
    ).toBe('where=Johns%20Creek%2CSuwanee&grade=1&kind=golf');
  });

  it('refuses a value it does not know', () => {
    expect(finderQuerySchema.safeParse({ price: 'cheap' }).success).toBe(false);
    expect(finderQuerySchema.safeParse({ kind: 'castles' }).success).toBe(false);
    expect(finderQuerySchema.safeParse({ grade: '99' }).success).toBe(false);
    // A stage it cannot read is the most restrictive one.
    expect(finderQuerySchema.parse({ stage: 'x' }).stage).toBe(0);
  });
});

describe("the finder on the server — Search's own conditions (phase1095)", () => {
  const north = { lat: 34.1, lng: -84.3 };
  const POOL2 = [
    place('big-old', 'Cumming', {
      ...north,
      homeFacts: {
        ...facts,
        since: '2024-12',
        built: { lo: 1990, mid: 1998, hi: 2004 },
        sqft: { lo: 2800, mid: 3600, hi: 4800 },
        lotAcres: { lo: 0.3, mid: 0.6, hi: 1.2 },
        duesMonthly: 90,
        beds: { lo: 4, mid: 5, hi: 6 },
        features: ['basement', 'mainBedroom'],
      },
      priceRange: { lo: 700_000, mid: 900_000, hi: 1_200_000, basis: 'sold', count: 40 },
    }),
    place('new-small', 'Cumming', {
      ...north,
      homeFacts: {
        ...facts,
        since: '2024-12',
        built: { lo: 2021, mid: 2024, hi: 2026 },
        sqft: { lo: 1800, mid: 2200, hi: 2600 },
        beds: { lo: 3, mid: 3, hi: 4 },
        features: [],
      },
      priceRange: { lo: 420_000, mid: 480_000, hi: 540_000, basis: 'sold', count: 30 },
    }),
    // South of downtown: a part of its own.
    place('south', 'South Fulton', { lat: 33.6, lng: -84.5 }),
  ];
  const find = (filters: Partial<FinderFilters>) => {
    const parsed = finderQuerySchema.parse(
      Object.fromEntries(
        new URLSearchParams(`${finderQuery({ ...NO_FILTERS, ...filters }, 'all')}&stage=4`),
      ),
    );
    const { stage: _stage, kind, ...read } = parsed;
    return findCommunities(POOL2, read, kind);
  };

  it('reads a price range with either end open, by overlap', () => {
    expect(find({ budget: { min: 600_000, max: null } })).toEqual(['big-old']);
    expect(find({ budget: { min: null, max: 500_000 } })).toEqual(['new-small']);
    expect(find({ budget: { min: 500_000, max: 750_000 } })).toEqual(['big-old', 'new-small']);
  });

  it('reads floors and ceilings', () => {
    expect(find({ bedsMin: 5 })).toEqual(['big-old']);
    expect(find({ bedsMin: 4 })).toEqual(['big-old', 'new-small']);
    expect(find({ sqftMin: 3000 })).toEqual(['big-old']);
    expect(find({ lotMin: 0.5 })).toEqual(['big-old']);
    expect(find({ builtSince: 2020 })).toEqual(['new-small']);
    // Counted with no dues on record: no HOA, inside any ceiling.
    expect(find({ duesMax: 100 })).toEqual(['big-old', 'new-small']);
    expect(find({ duesMax: 50 })).toEqual(['new-small']);
  });

  it('reads what most homes have, and homes still being built', () => {
    expect(find({ features: ['basement'] })).toEqual(['big-old']);
    expect(find({ features: ['basement', 'garage3'] })).toEqual([]);
    expect(find({ newHomes: true })).toEqual(['new-small']);
  });

  it('reads a part of the metro and a city on one side of it', () => {
    expect(find({ where: ['|south'] })).toEqual(['south']);
    expect(find({ where: ['Cumming|north'] })).toEqual(['big-old', 'new-small']);
    expect(find({ where: ['Cumming|south'] })).toEqual([]);
  });

  it('sends a place of work only with a most, and reads none without', () => {
    expect(finderQuery({ ...NO_FILTERS, commute: { to: 'perimeter', max: null } }, 'all')).toBe('');
    expect(finderQuery({ ...NO_FILTERS, commute: { to: 'perimeter', max: 45 } }, 'all')).toBe(
      'work=perimeter&rush=45',
    );
    // No minutes on file for any of them yet: none passes a drive asked.
    expect(find({ commute: { to: 'perimeter', max: 45 } })).toEqual([]);
  });
});

describe('the finder on the server — school district and the highway field (phase1096)', () => {
  // Northeast of downtown by its bearing, but its drive is to GA-400: North.
  const POOL3 = [
    place('ga400', 'Johns Creek', {
      lat: 34.05,
      lng: -84.05,
      schoolDistrict: 'Fulton County',
      highway: { display: '5 min', label: 'to GA-400' },
      // The card's third figure is the year built: no highway in it.
      glance: {
        place: { lead: 'Johns Creek, GA' },
        cells: [{ value: '2004', label: 'year built', topic: 'potential' }],
      },
    }),
    place('forsyth', 'Cumming', { lat: 34.2, lng: -84.14, schoolDistrict: 'Forsyth County' }),
  ];
  const find = (filters: Partial<FinderFilters>) => {
    const parsed = finderQuerySchema.parse(
      Object.fromEntries(
        new URLSearchParams(`${finderQuery({ ...NO_FILTERS, ...filters }, 'all')}&stage=4`),
      ),
    );
    const { stage: _stage, kind, ...read } = parsed;
    return findCommunities(POOL3, read, kind);
  };

  it('finds by school district, any of those chosen', () => {
    expect(find({ districts: ['Fulton County'] })).toEqual(['ga400']);
    expect(find({ districts: ['Fulton County', 'Forsyth County'] })).toEqual(['ga400', 'forsyth']);
  });

  it("reads the highway from its own field, not the card's figures", () => {
    expect(find({ where: ['|north'] })).toEqual(['ga400', 'forsyth']);
    expect(find({ where: ['|northeast'] })).toEqual([]);
  });
});
