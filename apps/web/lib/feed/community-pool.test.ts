import { cardProfileSchema } from '@/lib/zod/community-profile';
import { beforeAll, describe, expect, it } from 'vitest';
import { CARD_COLUMNS, projectCommunityPool } from './community-pool';

const row = {
  id: 'c1',
  slug: 'windward',
  name: 'Windward',
  city: 'Alpharetta',
  state: 'GA',
  cover_storage_path: 'windward.jpg',
  attributes: null,
  interests: null,
  residents_count: null,
  homeowners_pct: null,
};

describe('a card reads its parts of the profile alone', () => {
  beforeAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
  });

  it('asks for every part it parses, and for no whole profile', () => {
    const asked = [...CARD_COLUMNS.matchAll(/(\w+):profile->(\w+)/g)].map((m) => {
      expect(m[1]).toBe(m[2]);
      return m[1];
    });
    expect(asked.sort()).toEqual(Object.keys(cardProfileSchema.shape).sort());
    expect(CARD_COLUMNS).not.toMatch(/\bprofile(,|$)/);
  });

  it('carries the parts that are there, and leaves out those read as null', () => {
    const [card] = projectCommunityPool([
      {
        ...row,
        priceRange: {
          lo: 700000,
          mid: 900000,
          hi: 1200000,
          basis: 'sold',
          count: 41,
        },
        highway: {
          display: '6 min',
          label: 'to GA-400',
          basis: 'Google, off-peak',
        },
        homeFacts: null,
        schoolDistrict: null,
      },
    ]);
    expect(card?.priceRange?.mid).toBe(900000);
    expect(card?.highway).toEqual({ display: '6 min', label: 'to GA-400' });
    expect(card?.glance?.cells[0]?.value).toBe('$900K');
    expect(card).not.toHaveProperty('homeFacts');
    expect(card).not.toHaveProperty('schoolDistrict');
  });

  it('is still a card without a profile', () => {
    const [card] = projectCommunityPool([row]);
    expect(card?.glance?.place.lead).toBe('Alpharetta, GA');
    expect(card?.glance?.cells).toEqual([]);
  });
});
