/** A city's Facts for its page (phase1386). */
import { factRowsOf } from '@/lib/communities/facts-store';
import { describe, expect, it } from 'vitest';
import { cityFilmFacts, cityPageFacts } from './facts';

const answer = (at: string, ...lines: Array<[side: 'good' | 'watch', line: string]>) =>
  factRowsOf(
    'city',
    'milltown',
    {
      good: lines
        .filter(([s]) => s === 'good')
        .map(([, line]) => ({ line, why: 'It says so.', source: 'https://milltown.example/a' })),
      watch: lines
        .filter(([s]) => s === 'watch')
        .map(([, line]) => ({ line, why: 'It says so.', source: 'https://milltown.example/b' })),
    },
    'facts',
    at,
  ).map((r) => ({
    ...r,
    plain_side: r.side,
    plain_line: r.line,
    plain_why: r.why,
    worded_at: at,
    dropped_at: null as string | null,
  }));

describe('cityPageFacts', () => {
  it('prints the newest answer alone, each side in its order', () => {
    const rows = [
      ...answer('2026-12-25T00:00:00Z', ['good', 'An older answer’s']),
      ...answer(
        '2026-12-28T07:00:00Z',
        ['good', 'Catch the train on the square'],
        ['good', 'Morgan Stanley employs 2,500 here'],
        ['watch', 'An address here can be outside the city'],
      ),
    ];
    expect(cityPageFacts(rows)).toEqual({
      good: [
        {
          line: 'Catch the train on the square',
          why: 'It says so.',
          source: 'https://milltown.example/a',
        },
        {
          line: 'Morgan Stanley employs 2,500 here',
          why: 'It says so.',
          source: 'https://milltown.example/a',
        },
      ],
      watch: [
        {
          line: 'An address here can be outside the city',
          why: 'It says so.',
          source: 'https://milltown.example/b',
        },
      ],
    });
  });

  it('leaves off a line a reviewer marked and one the rules keep off the page', () => {
    const rows = answer(
      '2026-12-28T07:00:00Z',
      ['good', 'Catch the train on the square'],
      ['good', 'Marked on review'],
      ['watch', 'So of every city'],
    );
    (rows[1] as { dropped_at: string | null }).dropped_at = '2026-12-28T08:00:00Z';
    (rows[2] as { left_out: string | null }).left_out = 'everywhere';
    expect(cityPageFacts(rows)).toEqual({
      good: [
        {
          line: 'Catch the train on the square',
          why: 'It says so.',
          source: 'https://milltown.example/a',
        },
      ],
      watch: [],
    });
  });

  it('gives nothing for a city with no fact, or with an answer not yet in plain words', () => {
    expect(cityPageFacts([])).toBeUndefined();
    const raw = answer('2026-12-28T07:00:00Z', ['good', 'As found']).map((r) => ({
      ...r,
      plain_side: null,
      plain_line: null,
      plain_why: null,
    }));
    expect(cityPageFacts(raw)).toBeUndefined();
  });
});

describe('cityFilmFacts (phase1403)', () => {
  it('gives a film what the page prints, the good first, less what is still to come', () => {
    const rows = answer(
      '2026-12-28T07:00:00Z',
      ['watch', 'Trucks crowd the Highway 53 exit'],
      ['good', 'No town property tax on your home'],
      ['good', 'A new bridge will be built over Route 316'],
    );
    expect(cityFilmFacts(rows).map((f) => [f.side, f.line])).toEqual([
      ['good', 'No town property tax on your home'],
      ['watch', 'Trucks crowd the Highway 53 exit'],
    ]);
    expect(cityFilmFacts([])).toEqual([]);
  });
});
