import { pickBriefSchema } from '@/lib/zod/buyer-brief';
import { highKey } from '@percho/shared/finder';
import { traitBits } from '@percho/shared/finder-homes';
import { describe, expect, it } from 'vitest';
import {
  type ListHome,
  asksMoreThanPrice,
  asksNothing,
  budgetWords,
  buyerPicks,
  criteriaWords,
  defaultTitle,
  fitsList,
  homeFitsFilters,
  inBudget,
  newHomes,
  pickCode,
  withAdded,
} from './rules';

describe('fitsList', () => {
  const home = { price: 760_000, beds: 3, sqft: 2_400, high: 'North Gwinnett', middle: null };
  const brief = pickBriefSchema.parse({
    price: { min: 650_000, max: 850_000 },
    bedsMin: 4,
    high: ['North Gwinnett'],
    readOn: '2026-12-18',
  });

  it('goes by the price bands on a list made before phase1127', () => {
    expect(fitsList(home, { filters: { price: ['to1m'] }, brief: null })).toBe(true);
    expect(fitsList(home, { filters: { price: ['to750'] }, brief: null })).toBe(false);
  });

  it('goes by the range, the bedrooms and the size asked for', () => {
    const fits = (filters: Parameters<typeof homeFitsFilters>[1]) =>
      fitsList(home, { filters, brief: null });
    expect(fits({})).toBe(true);
    // Both ends of a range are in it, as the finder takes them.
    expect(fits({ budget: { min: 760_000, max: 760_000 } })).toBe(true);
    expect(fits({ budget: { min: 775_000, max: null } })).toBe(false);
    expect(fits({ budget: { min: null, max: 750_000 } })).toBe(false);
    expect(fits({ bedsMin: 3 })).toBe(true);
    expect(fits({ bedsMin: 4 })).toBe(false);
    expect(fits({ sqftMin: 2_000 })).toBe(true);
    expect(fits({ sqftMin: 2_500 })).toBe(false);
  });

  it('leaves out a home that does not say what was asked', () => {
    const bare = { ...home, price: null, beds: null, sqft: null };
    expect(homeFitsFilters(bare, {})).toBe(true);
    expect(homeFitsFilters(bare, { budget: { min: null, max: 900_000 } })).toBe(false);
    expect(homeFitsFilters(bare, { bedsMin: 3 })).toBe(false);
    expect(homeFitsFilters(bare, { sqftMin: 2_000 })).toBe(false);
  });

  it('says when more than a price is asked of a home', () => {
    expect(asksMoreThanPrice({ price: ['to750'] })).toBe(false);
    expect(asksMoreThanPrice({ budget: { min: null, max: 900_000 }, bedsMin: null })).toBe(false);
    expect(asksMoreThanPrice({ bedsMin: 4 })).toBe(true);
  });

  it('says when nothing is asked of a home, its price neither', () => {
    expect(asksNothing({})).toBe(true);
    expect(asksNothing({ price: [], budget: { min: null, max: null }, bedsMin: null })).toBe(true);
    expect(asksNothing({ price: ['to750'] })).toBe(false);
    expect(asksNothing({ budget: { min: null, max: 900_000 } })).toBe(false);
    expect(asksNothing({ sqftMin: 2_000 })).toBe(false);
  });

  it('holds each home of a list chosen by the homes for sale to all of it (phase1653)', () => {
    const live = {
      price: 760_000,
      beds: 3,
      baths: 2.5,
      sqft: 2_400,
      acres: 0.2,
      built: 2001,
      kind: 'house' as const,
      hoa: null,
      traits: traitBits(['basement']),
      pending: false,
      high: null,
    };
    const listed = { ...home, live, of: { gated: false, dues: 90, county: 'Gwinnett' } };
    const fits = (filters: Parameters<typeof homeFitsFilters>[1], h: ListHome = listed) =>
      fitsList(h, { filters: { by: 'homes', ...filters }, brief: null });
    expect(fits({})).toBe(true);
    expect(fits({ bathsMin: 3 })).toBe(false);
    expect(fits({ builtSince: 2000, traits: ['basement'], lotMin: null })).toBe(true);
    expect(fits({ traits: ['basement', 'garage3'] })).toBe(false);
    // Its own fee is not said: the usual one there stands for it.
    expect(fits({ duesMax: 100 })).toBe(true);
    expect(fits({ amenities: ['gated'] })).toBe(false);
    // A list that named only a high school shows the homes of that school.
    expect(fits({ where: [highKey('North Gwinnett High School', 'Gwinnett')] })).toBe(true);
    expect(fits({ where: [highKey('Mill Creek High School', 'Gwinnett')] })).toBe(false);
    expect(fits({ where: [highKey('Mill Creek High School', 'Gwinnett'), 'Suwanee|GA'] })).toBe(
      true,
    );
    expect(fits({}, { ...listed, live: null })).toBe(false);
    // The same conditions on a list from before ask three things of a home.
    expect(
      fitsList(listed, { filters: { builtSince: 2020, traits: ['garage3'] }, brief: null }),
    ).toBe(true);
    expect(asksMoreThanPrice({ by: 'homes', traits: ['new'] })).toBe(true);
    expect(asksMoreThanPrice({ by: 'homes', budget: { min: null, max: 1 } })).toBe(false);
    expect(asksMoreThanPrice({ traits: ['new'] })).toBe(false);
    expect(asksNothing({ by: 'homes', amenities: ['pool'] })).toBe(true);
    expect(asksNothing({ by: 'homes', kinds: ['house'] })).toBe(false);
  });

  it('goes by the brief alone on a buyer’s own page', () => {
    expect(fitsList(home, { filters: { price: ['to1m'] }, brief })).toBe(false);
    expect(fitsList({ ...home, beds: 4 }, { filters: {}, brief })).toBe(true);
  });
});

describe('inBudget', () => {
  it('takes any price when no band is chosen', () => {
    expect(inBudget(null, [])).toBe(true);
    expect(inBudget(2_590_000, [])).toBe(true);
  });
  it('takes a price inside any chosen band, the lower end in and the upper out', () => {
    expect(inBudget(500_000, ['to750'])).toBe(true);
    expect(inBudget(749_999, ['to750'])).toBe(true);
    expect(inBudget(750_000, ['to750'])).toBe(false);
    expect(inBudget(472_000, ['to750'])).toBe(false);
    expect(inBudget(472_000, ['under500', 'to1m'])).toBe(true);
    expect(inBudget(9_000_000, ['over1500'])).toBe(true);
  });
  it('leaves out a home with no price once a band is chosen', () => {
    expect(inBudget(null, ['to750'])).toBe(false);
  });
});

describe('newHomes', () => {
  it('is what is in budget and neither sent nor passed over, in order', () => {
    expect(newHomes(['a', 'b', 'c', 'd'], ['a'], ['c'])).toEqual(['b', 'd']);
    expect(newHomes([], ['a'], [])).toEqual([]);
  });
});

describe('withAdded', () => {
  it('adds each once, keeping the first order', () => {
    expect(withAdded(['a', 'b'], ['b', 'c', 'c'])).toEqual(['a', 'b', 'c']);
  });
});

describe('pickCode', () => {
  it('is ten unambiguous letters and digits, different each time', () => {
    const a = pickCode();
    expect(a).toMatch(/^[a-hjkmnp-z2-9]{10}$/);
    expect(new Set(Array.from({ length: 50 }, pickCode)).size).toBe(50);
  });
});

describe('budgetWords / defaultTitle', () => {
  it('reads a run of bands as one range', () => {
    expect(budgetWords(['to750'])).toBe('$500K – $750K');
    expect(budgetWords(['under500', 'to750'])).toBe('under $750K');
    expect(budgetWords(['to1500', 'over1500'])).toBe('over $1M');
    expect(budgetWords(['to750', 'to1m'])).toBe('$500K – $1M');
    expect(budgetWords([])).toBeNull();
  });
  it('names the places and the budget', () => {
    expect(defaultTitle({ where: ['Suwanee', 'Johns Creek'], price: ['under500', 'to750'] })).toBe(
      'Suwanee & Johns Creek under $750K',
    );
    expect(defaultTitle({ where: ['Suwanee'], price: ['to750'] })).toBe('Suwanee, $500K – $750K');
    expect(defaultTitle({ where: [], price: [] })).toBe('Communities');
    expect(defaultTitle({ where: ['Suwanee', 'Cumming', 'Canton'], price: [] })).toBe('Suwanee +2');
    expect(
      defaultTitle({ where: ['|north'], price: [], budget: { min: null, max: 900_000 } }),
    ).toBe('North Atlanta up to $900K');
  });
});

describe('criteriaWords', () => {
  it('says the kind, budget, schools and drive that were chosen', () => {
    expect(criteriaWords({ kinds: ['house'], price: ['to750'], grade: 2, minutes: 10 })).toEqual([
      'Houses',
      '$500K – $750K',
      'Great schools or better',
      '10 min or less to a highway',
    ]);
    // Any B is "Good" (phase1100): an older list kept "B or better".
    expect(criteriaWords({ grade: 4 })).toEqual(['Good schools or better']);
    expect(criteriaWords({ price: ['under500'] })).toEqual(['Under $500K']);
    expect(criteriaWords(null)).toEqual([]);
  });
  it("says Search's conditions (phase1127), and not what the community shares", () => {
    expect(
      criteriaWords({
        kinds: ['house'],
        price: [],
        budget: { min: 500_000, max: 900_000 },
        bedsMin: 4,
        sqftMin: 2500,
        lotMin: 0.5,
        builtSince: 2010,
        features: ['basement'],
        newHomes: true,
        duesMax: 200,
        districts: ['Forsyth County'],
        amenities: ['pool'],
        commute: { to: 'perimeter', max: 45 },
      }),
    ).toEqual([
      'Houses',
      '$500K – $900K',
      '4+ bedrooms',
      '2,500+ sq ft',
      '1/2 acre lots or larger',
      'Built since 2010',
      'Basement',
      'New construction',
      'HOA at most $200 a month',
      'Forsyth County Schools',
      '45 min or less to Perimeter at rush hour',
    ]);
    // A place of work with no most, and a range open at both ends, asked nothing.
    expect(
      criteriaWords({ commute: { to: 'airport', max: null }, budget: { min: null, max: null } }),
    ).toEqual([]);
  });
});

describe('buyerPicks', () => {
  const row = (id: string, sent: string, agent = 'a1') => ({
    id,
    code: `code${id}`,
    title: `List ${id}`,
    agent_id: agent,
    community_ids: ['c1', 'c2', 'c3', 'c4'],
    city_ids: [] as string[],
    sent_at: sent,
  });
  const agents = new Map([['a1', { id: 'a1', name: 'Qiao', photoUrl: null, brokerage: 'KW' }]]);
  const covers = new Map([
    ['c1', 'u1'],
    ['c3', 'u3'],
    ['c4', 'u4'],
  ]);

  it('names the agent, links the page, counts hearts on its own communities only', () => {
    const [p] = buyerPicks(
      [row('p1', '2026-12-10T00:00:00Z')],
      agents,
      [
        { pick_id: 'p1', community_id: 'c1', verdict: 'like' },
        { pick_id: 'p1', community_id: 'c2', verdict: 'pass' },
        { pick_id: 'p1', community_id: 'gone', verdict: 'like' },
        { pick_id: 'p2', community_id: 'c3', verdict: 'like' },
      ],
      covers,
      'https://www.percho.co',
    );
    expect(p).toEqual({
      code: 'codep1',
      url: 'https://www.percho.co/p/codep1',
      title: 'List p1',
      agent: { id: 'a1', name: 'Qiao', photoUrl: null, brokerage: 'KW' },
      communities: 4,
      cities: 0,
      liked: 1,
      covers: ['u1', 'u3', 'u4'],
      likedCovers: ['u1'],
      sentAt: '2026-12-10T00:00:00Z',
    });
  });

  it('counts a city as a place: first in the covers, its heart counted (phase916)', () => {
    const [p] = buyerPicks(
      [{ ...row('p1', '2026-12-10T00:00:00Z'), city_ids: ['town'] }],
      agents,
      [{ pick_id: 'p1', community_id: 'town', verdict: 'like' }],
      new Map([...covers, ['town', 'ut']]),
      'o',
    );
    expect(p?.cities).toBe(1);
    expect(p?.liked).toBe(1);
    expect(p?.covers).toEqual(['ut', 'u1', 'u3', 'u4']);
    expect(p?.likedCovers).toEqual(['ut']);
  });

  it('puts the newest first and leaves out a list whose agent is gone', () => {
    const out = buyerPicks(
      [
        row('old', '2026-12-01T00:00:00Z'),
        row('new', '2026-12-09T00:00:00Z'),
        row('orphan', '2026-12-10T00:00:00Z', 'gone'),
      ],
      agents,
      [],
      covers,
      'o',
    );
    expect(out.map((p) => p.code)).toEqual(['codenew', 'codeold']);
  });
});
