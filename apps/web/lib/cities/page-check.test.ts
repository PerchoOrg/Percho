import { describe, expect, it } from 'vitest';
import { CITY_TOOLS, cityPageGaps, missingTools } from './page-check';

const allTools = CITY_TOOLS.map((label) => ({ label }));
const place = (name: string, extra: Partial<{ photoUrl: string; summary: string }> = {}) => ({
  name,
  photoUrl: 'https://x/p.jpg',
  summary: 'A park.',
  ...extra,
});

describe('missingTools', () => {
  it('names the homes sites Woodstock lacked without a Redfin row', () => {
    const woodstock = allTools.filter((t) => !['Redfin', 'Trulia', 'Homes.com'].includes(t.label));
    expect(missingTools(woodstock)).toEqual(['Redfin', 'Trulia', 'Homes.com']);
  });

  it('is empty when every Tool is there, whatever else is', () => {
    expect(missingTools([...allTools, { label: 'City of Woodstock' }])).toEqual([]);
  });
});

describe('cityPageGaps', () => {
  it('holds a page without Tools or limits', () => {
    const gaps = cityPageGaps({ links: [], hasLimits: false });
    expect(gaps.blocking).toHaveLength(2);
    expect(gaps.blocking[1]).toMatch(/limits/);
  });

  it("holds a place with no sentence, as Milton's Windsor Stables", () => {
    const gaps = cityPageGaps({
      links: allTools,
      hasLimits: true,
      kinds: [{ label: 'Outdoors', places: [place('Windsor Stables', { summary: '' })] }],
    });
    expect(gaps.blocking).toEqual(['highlights without a sentence: Windsor Stables']);
  });

  it('tells a place asked for with nothing to say, without holding the page', () => {
    const silent = { ...place('Kennesaw Marketplace', { summary: '' }), nothingToSay: true };
    const gaps = cityPageGaps({
      links: allTools,
      hasLimits: true,
      kinds: [{ label: 'Shopping', places: [place('a'), place('b'), place('c'), silent] }],
    });
    expect(gaps.blocking).toEqual([]);
    expect(gaps.notes).toEqual(['nothing worth saying of: Kennesaw Marketplace']);
  });

  it('tells a thin kind without holding the page', () => {
    const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => place(n));
    const gaps = cityPageGaps({
      links: allTools,
      hasLimits: true,
      kinds: [
        { label: 'Outdoors', places: six },
        { label: 'Groceries & errands', places: [place('Publix')] },
      ],
    });
    expect(gaps.blocking).toEqual([]);
    expect(gaps.notes).toEqual(['thin kinds: Groceries & errands 1']);
  });

  it('holds a page with no places at all', () => {
    expect(cityPageGaps({ links: allTools, hasLimits: true, kinds: [] }).blocking).toEqual([
      'no highlights',
    ]);
  });
});
