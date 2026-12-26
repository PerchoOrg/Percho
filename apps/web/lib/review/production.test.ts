import { currentVersion } from '@/lib/content/versions';
import { describe, expect, it } from 'vitest';
import { behind, census } from './production';

const stamp = (over: Record<string, unknown>) => ({
  level: 'community' as const,
  place_id: 'a',
  track: 'research',
  version: 5,
  run_id: null as string | null,
  made_at: '2026-12-23T10:00:00Z',
  ...over,
});

describe('which version each place stands on', () => {
  it('takes the newest making of a place and track', () => {
    const { stamps, census: counts } = census(
      [
        stamp({ version: 6, made_at: '2026-12-12T10:00:00Z' }),
        stamp({ version: 7, made_at: '2026-12-25T10:00:00Z' }),
        stamp({ place_id: 'b', version: 5 }),
      ],
      new Map(),
    );
    expect(stamps['community:a']).toEqual({ research: 7 });
    expect(stamps['community:b']).toEqual({ research: 5 });
    expect(counts.research).toEqual([
      { v: 7, all: 1, show: 0 },
      { v: 5, all: 1, show: 0 },
    ]);
  });

  it('counts a film on show by the run it was cut from, not by a newer research waiting', () => {
    const { census: counts } = census(
      [
        stamp({
          version: 6,
          run_id: 'film-run',
          made_at: '2026-12-12T10:00:00Z',
        }),
        stamp({
          version: 7,
          run_id: 'new-run',
          made_at: '2026-12-25T10:00:00Z',
        }),
      ],
      new Map([['community:a', 'film-run']]),
    );
    expect(counts.research).toEqual([
      { v: 7, all: 1, show: 0 },
      { v: 6, all: 0, show: 1 },
    ]);
  });

  it('counts a page part on show by its newest making, whatever run made the film', () => {
    const { census: counts } = census(
      [stamp({ track: 'facts', version: 4 })],
      new Map([['community:a', 'film-run']]),
    );
    expect(counts.facts).toEqual([{ v: 4, all: 1, show: 1 }]);
  });

  it('says how many places on show were made by a version older than today’s', () => {
    // A wording that asks the same of the film's places is no version (phase1315): the research stands at 7.
    expect(currentVersion('research')).toBe(7);
    expect(
      behind(
        [
          { v: 7, all: 14, show: 6 },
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
