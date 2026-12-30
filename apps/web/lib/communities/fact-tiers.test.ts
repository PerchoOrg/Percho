import { factTiers } from '@percho/shared/community-profile';
import { describe, expect, it } from 'vitest';
import { type TierPlace, tierFacts, tierPrompt, tiersIn, toTier } from './fact-tiers';
import type { AnyFactRow } from './facts-store';
import { pageFacts } from './plain-facts';

const row = (side: 'good' | 'watch', place: number, line: string, more: Partial<AnyFactRow> = {}) =>
  ({
    answer: 'a1',
    asked_by: 'facts',
    found_at: '2026-12-30T00:00:00Z',
    worded_at: '2026-12-30T00:00:00Z',
    side,
    place,
    line,
    why: `${line}, in a sentence.`,
    source: 'https://example.org/page',
    plain_side: side,
    plain_line: line,
    plain_why: `${line}, in a sentence.`,
    left_out: null,
    ...more,
  }) as AnyFactRow;
const windward: TierPlace = { id: 'w', name: 'Windward', city: 'Alpharetta', state: 'GA' };

describe('the head a fact is drawn under', () => {
  it('says what the place is, by level, and what each head takes', () => {
    const facts = [{ id: 'f1', line: 'One way in and out', why: 'On Bell Road.' }];
    const community = tierPrompt('community', windward, facts);
    expect(community).toContain('Windward, a community in Alpharetta, GA.');
    expect(tierPrompt('city', { name: 'Marietta', state: 'GA' }, facts)).toContain(
      'Marietta, a city, GA.',
    );
    expect(tierPrompt('area', { name: 'Greater Atlanta', state: 'GA' }, facts)).toContain(
      'Greater Atlanta, a metro area, GA.',
    );
    for (const said of ['"perk"', '"know"', '"heads_up"', 'BOTH must hold', 'One way in and out'])
      expect(community).toContain(said);
  });

  it('reads a head and a place under it for each id asked about, once', () => {
    const got = tiersIn(
      'So:\n{"perk":["f2","x9","f1"],"know":["f1","f3"],"heads_up":["f4"],"other":["f5"]}',
      ['f1', 'f2', 'f3', 'f4', 'f5'],
    );
    expect(Object.fromEntries(got)).toEqual({
      f2: { tier: 'perk', rank: 0 },
      f1: { tier: 'perk', rank: 1 },
      f3: { tier: 'know', rank: 0 },
      f4: { tier: 'heads_up', rank: 0 },
    });
    expect(tiersIn('no JSON at all', ['f1']).size).toBe(0);
    expect(tiersIn('{"perk": [', ['f1']).size).toBe(0);
  });

  it('asks only about what a page may print, and not which list a fact was found in', async () => {
    const rows = [
      row('watch', 0, 'New buyers pay $2,472'),
      row('good', 0, 'Rent a pontoon'),
      row('watch', 1, 'Homes sell for $900K', { left_out: 'rule' }),
      row('watch', 2, 'Marked by a reviewer', { dropped_at: '2026-12-30T01:00:00Z' }),
      row('watch', 3, 'Expect detours to March'),
    ];
    let asked = '';
    const done = await tierFacts('community', windward, rows, async (prompt) => {
      asked = prompt;
      return '{"perk":["f3"],"know":[],"heads_up":["f2"]}';
    });
    expect(asked).not.toContain('Homes sell for');
    expect(asked).not.toContain('Marked by a reviewer');
    expect(asked).not.toMatch(/"(side|good|watch)"/);
    expect(done).toEqual({ asked: 3, unanswered: 1 });
    expect(rows.map((r) => [r.tier ?? null, r.tier_rank ?? null])).toEqual([
      ['heads_up', 0],
      ['perk', 0],
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it('leaves out an area’s fact in no group, and asks nothing of a place with none', async () => {
    const rows = [row('good', 0, 'In no group'), row('good', 1, 'Hot', { topic: 'weather' })];
    expect(toTier('area', rows).map((f) => f.line)).toEqual(['Hot']);
    expect(
      await tierFacts('area', windward, rows.slice(0, 1), async () => {
        throw new Error('asked');
      }),
    ).toEqual({ asked: 0, unanswered: 0 });
  });
});

describe('a page’s facts by head', () => {
  it('carries each fact’s head from its row to the page, in the order it was given', () => {
    const page = pageFacts([
      row('good', 0, 'Bellevue has 148,285 jobs', { tier: 'know', tier_rank: 1 }),
      row('good', 1, 'Walk to the lake', { tier: 'perk', tier_rank: 0 }),
      row('watch', 0, 'Closures end in 2027', { tier: 'know', tier_rank: 0 }),
      row('watch', 1, 'One way in and out', { tier: 'heads_up', tier_rank: 0 }),
    ]);
    // The two lists are what they were: the films and the older apps read them.
    expect(page.good.map((f) => f.line)).toEqual(['Bellevue has 148,285 jobs', 'Walk to the lake']);
    const heads = factTiers(page);
    expect(heads.perk.map((f) => f.line)).toEqual(['Walk to the lake']);
    expect(heads.know.map((f) => f.line)).toEqual([
      'Closures end in 2027',
      'Bellevue has 148,285 jobs',
    ]);
    expect(heads.heads_up.map((f) => f.line)).toEqual(['One way in and out']);
  });

  it('takes a fact nobody sorted for a perk or a plain fact, never for a heads up', () => {
    const page = pageFacts([row('good', 0, 'A lake'), row('watch', 0, 'A roundabout is planned')]);
    expect(page.good[0]).not.toHaveProperty('tier');
    const heads = factTiers(page);
    expect([heads.perk.length, heads.know.length, heads.heads_up.length]).toEqual([1, 1, 0]);
  });
});
