import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import { findCommunities } from '@/lib/feed/finder';
import { finderQuerySchema } from '@/lib/zod/finder';
import {
  type FinderFilters,
  type FinderKind,
  NO_FILTERS,
  finderQuery,
} from '@percho/shared/finder';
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
