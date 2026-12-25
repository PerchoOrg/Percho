import { redoFrom } from '@/lib/content/versions';
import { describe, expect, it } from 'vitest';
import { behind, census } from './production';

const stamp = (over: Record<string, unknown>) => ({
  level: 'community' as const,
  place_id: 'a',
  track: 'research',
  version: 9,
  run_id: null as string | null,
  made_at: '2026-12-23T10:00:00Z',
  ...over,
});

describe('which version each place stands on', () => {
  it('takes the newest making of a place and track', () => {
    const { stamps, census: counts } = census(
      [
        stamp({ version: 6, made_at: '2026-12-12T10:00:00Z' }),
        stamp({ version: 11, made_at: '2026-12-25T10:00:00Z' }),
        stamp({ place_id: 'b', version: 9 }),
      ],
      new Map(),
    );
    expect(stamps['community:a']).toEqual({ research: 11 });
    expect(stamps['community:b']).toEqual({ research: 9 });
    expect(counts.research).toEqual([
      { v: 11, all: 1, show: 0 },
      { v: 9, all: 1, show: 0 },
    ]);
  });

  it('counts a film on show by the run it was cut from, not by a newer research waiting', () => {
    const { census: counts } = census(
      [
        stamp({ version: 6, run_id: 'film-run', made_at: '2026-12-12T10:00:00Z' }),
        stamp({ version: 11, run_id: 'new-run', made_at: '2026-12-25T10:00:00Z' }),
      ],
      new Map([['community:a', 'film-run']]),
    );
    expect(counts.research).toEqual([
      { v: 11, all: 1, show: 0 },
      { v: 6, all: 0, show: 1 },
    ]);
  });

  it('counts a page part on show by its newest making, whatever run made the film', () => {
    const { census: counts } = census(
      [stamp({ track: 'facts.ask', version: 3 })],
      new Map([['community:a', 'film-run']]),
    );
    expect(counts['facts.ask']).toEqual([{ v: 3, all: 1, show: 1 }]);
  });

  it('says how many places on show were made by a version that comes out otherwise', () => {
    // Since v7 a community's research asks the same of the film's places.
    expect(redoFrom('research')).toBe(7);
    expect(
      behind(
        [
          { v: 11, all: 5, show: 2 },
          { v: 9, all: 9, show: 4 },
          { v: 6, all: 4, show: 4 },
          { v: 4, all: 3, show: 3 },
        ],
        'research',
      ),
    ).toBe(7);
    expect(behind(undefined, 'research')).toBe(0);
  });

  it('counts no place behind for being older than a track’s first written version', () => {
    expect(behind([{ v: 0, all: 55, show: 55 }], 'city.script')).toBe(0);
  });
});
