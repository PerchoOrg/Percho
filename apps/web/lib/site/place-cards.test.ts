import type { CommunityProfile } from '@percho/shared/community-profile';
import { describe, expect, it } from 'vitest';
import { placeCards } from './place-cards';

const EMPTY: CommunityProfile = {
  asOf: '2026-11-15',
  verdict: { good: ['Private 200-acre lake'], watch: ['4,589 neighbours'] },
  sources: [],
};
const FACTS: NonNullable<CommunityProfile['homeFacts']> = {
  sales: 134,
  since: '2024-12',
  kinds: ['house'],
  amenities: ['pool', 'gated'],
};
const card = (p: Partial<CommunityProfile>, name: string) =>
  placeCards({ ...EMPTY, ...p }).find((c) => c.name === name);

describe('placeCards', () => {
  it('draws nothing for a profile with nothing behind its cards, and never the old verdict', () => {
    expect(placeCards(EMPTY)).toEqual([]);
  });

  it("keeps the app's order", () => {
    const names = placeCards({
      ...EMPTY,
      highway: { display: '3 min', label: 'to GA-400', basis: '' },
      nearest: [{ kind: 'park', name: 'Union Hill Park', miles: 0.2 }],
      ranks: { rows: [{ group: 'Schools', label: 'High', rank: '#31', of: 'of 443 in GA' }] },
      homeFacts: { ...FACTS, duesMonthly: 81, sqft: { lo: 2602, mid: 3911, hi: 7346 } },
      priceRange: { lo: 694500, mid: 900000, hi: 1900000, basis: 'sold', count: 134 },
    } as CommunityProfile).map((c) => c.name);
    expect(names).toEqual([
      'Price',
      'Homes',
      'Community',
      'Schools',
      'Convenience',
      'Getting around',
    ]);
  });

  it('prints the HOA fee by the month, as the figures over the page do, not the yearly dues', () => {
    const c = card(
      {
        homeFacts: { ...FACTS, duesMonthly: 81 },
        dues: {
          display: '$824',
          period: 'a year',
          headline: 'The lake is yours. The pool is a club.',
          tile: { included: '', separate: '' },
          included: [{ title: 'Lake Windward' }, { title: 'Parks' }],
          separate: [{ title: 'Racket Social Club' }],
        },
      },
      'Community',
    );
    expect(c?.title).toBe('The lake is yours. The pool is a club.');
    expect(c?.rows).toEqual([
      { label: 'HOA fee', figure: '$80 a month' },
      { label: 'Included', note: 'Lake Windward, Parks' },
    ]);
  });

  it('names what is shared where research has no line for it', () => {
    expect(card({ homeFacts: FACTS }, 'Community')?.rows).toEqual([
      { label: 'Shared', note: 'Pool, gated entrance' },
    ]);
  });

  it('says whose sales the figures are where the community has none of its own', () => {
    const p: Partial<CommunityProfile> = {
      salesOf: 'Windward',
      priceRange: { lo: 500000, mid: 500000, hi: 500000, basis: 'sold', count: 1 },
      homeFacts: { ...FACTS, built: { lo: 1990, mid: 1990, hi: 1990 } },
    };
    expect(card(p, 'Price')).toMatchObject({
      title: 'What homes across Windward sold for',
      rows: [{ label: 'Median price', under: '1 sale', figure: '$500K' }],
    });
    expect(card(p, 'Homes')).toMatchObject({
      title: 'Houses across Windward',
      rows: [{ label: 'Built', figure: '1990' }],
    });
  });

  it('puts the drives nearest first after the on-ramp, each with its rush hour', () => {
    const c = card(
      {
        highway: { display: '3 min', label: 'to GA-400', basis: '' },
        commute: {
          asOf: '2026-12-25',
          to: { downtown: { offPeak: 48, rush: 69 }, perimeter: { offPeak: 28, rush: 46 } },
        },
      },
      'Getting around',
    );
    expect(c?.rows).toEqual([
      { label: 'GA-400', under: 'nearest on-ramp', figure: '3 min' },
      { label: 'Perimeter Center', figure: '28 min', note: '46 min at rush hour' },
      { label: 'Downtown Atlanta', figure: '48 min', note: '69 min at rush hour' },
    ]);
  });

  it('has the flood zone with the homes and the hospital with what is close by', () => {
    const p: Partial<CommunityProfile> = {
      safety: {
        rows: [
          { label: 'Hospital', name: 'Emory Johns Creek Hospital', note: '4.2 mi' },
          { label: 'Flood zone', name: 'Minimal flood hazard', note: 'Zone X' },
        ],
      },
    };
    expect(card(p, 'Homes')?.rows).toEqual([
      { label: 'Flood zone', figure: 'Zone X', note: 'Minimal flood hazard' },
    ]);
    expect(card(p, 'Convenience')?.rows).toEqual([
      { label: 'Hospital', figure: '4.2 mi', note: 'Emory Johns Creek Hospital' },
    ]);
  });
});
