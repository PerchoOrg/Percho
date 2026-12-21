import { pickBriefSchema } from '@/lib/zod/buyer-brief';
import { describe, expect, it } from 'vitest';
import {
  budgetWords,
  buyerPicks,
  criteriaWords,
  defaultTitle,
  fitsList,
  inBudget,
  newHomes,
  pickCode,
  withAdded,
} from './rules';

describe('fitsList', () => {
  const home = { price: 760_000, beds: 3, high: 'North Gwinnett', middle: null };
  const brief = pickBriefSchema.parse({
    price: { min: 650_000, max: 850_000 },
    bedsMin: 4,
    high: ['North Gwinnett'],
    readOn: '2026-12-18',
  });

  it('goes by the price bands on a list made in the app', () => {
    expect(fitsList(home, { bands: ['to1m'], brief: null })).toBe(true);
    expect(fitsList(home, { bands: ['to750'], brief: null })).toBe(false);
  });

  it('goes by the brief alone on a buyer’s own page', () => {
    expect(fitsList(home, { bands: ['to1m'], brief })).toBe(false);
    expect(fitsList({ ...home, beds: 4 }, { bands: [], brief })).toBe(true);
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
  const agents = new Map([['a1', { name: 'Qiao', photoUrl: null, brokerage: 'KW' }]]);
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
      agent: { name: 'Qiao', photoUrl: null, brokerage: 'KW' },
      communities: 4,
      cities: 0,
      liked: 1,
      covers: ['u1', 'u3', 'u4'],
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
    expect(p?.covers).toEqual(['ut', 'u1', 'u3']);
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
