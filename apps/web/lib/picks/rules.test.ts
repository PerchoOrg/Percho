import { describe, expect, it } from 'vitest';
import {
  budgetWords,
  criteriaWords,
  defaultTitle,
  inBudget,
  newHomes,
  pickCode,
  withAdded,
} from './rules';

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
    expect(defaultTitle({ where: [], price: [] })).toBe('Communities for you');
    expect(defaultTitle({ where: ['Suwanee', 'Cumming', 'Canton'], price: [] })).toBe(
      'Suwanee +2 for you',
    );
  });
});

describe('criteriaWords', () => {
  it('says the kind, budget, schools and drive that were chosen', () => {
    expect(criteriaWords({ kinds: ['house'], price: ['to750'], grade: 2, minutes: 10 })).toEqual([
      'Houses',
      '$500K – $750K',
      'Schools A− or better',
      '10 min or less to a highway',
    ]);
    expect(criteriaWords({ price: ['under500'] })).toEqual(['Under $500K']);
    expect(criteriaWords(null)).toEqual([]);
  });
});
