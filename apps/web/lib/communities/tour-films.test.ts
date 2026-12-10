import { OFF_AIR_AT } from '@/lib/poi/tour-steps/assemble';
import { describe, expect, it } from 'vitest';
import { formatLength, pickFilms, summarizeFilm } from './tour-films';

describe('summarizeFilm', () => {
  it('counts shots and seconds per part, in the order the parts first play', () => {
    const s = summarizeFilm([
      { bucket: 'overview', duration_s: 4.5 },
      { bucket: 'daily_errands', duration_s: 4 },
      { bucket: 'overview', duration_s: 4.5 },
      { bucket: null, duration_s: 3 },
    ]);
    expect(s).toEqual({
      photos: 4,
      seconds: 16,
      sections: [
        { name: 'Overview', photos: 2, seconds: 9 },
        { name: 'Daily errands', photos: 1, seconds: 4 },
        { name: 'Other', photos: 1, seconds: 3 },
      ],
    });
  });

  it('is null for a cut with no shots', () => {
    expect(summarizeFilm([])).toBeNull();
    expect(summarizeFilm(null)).toBeNull();
  });
});

describe('formatLength', () => {
  it('reads as minutes and seconds', () => {
    expect(formatLength(124.53)).toBe('2:05');
    expect(formatLength(61.6)).toBe('1:02');
  });
});

describe('pickFilms', () => {
  const P = 'place';
  it('describes the newest cut on show and flags a newer off-air cut for review', () => {
    const m = pickFilms([
      {
        id: 'a',
        placeId: P,
        status: 'ready',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      {
        id: 'b',
        placeId: P,
        status: 'ready',
        created_at: '2026-12-05T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
      },
      {
        id: 'c',
        placeId: P,
        status: 'ready',
        created_at: OFF_AIR_AT,
        updated_at: '2026-12-08T00:00:00Z',
      },
      {
        id: 'd',
        placeId: P,
        status: 'failed',
        created_at: '2026-12-09T00:00:00Z',
        updated_at: '2026-12-09T00:00:00Z',
      },
    ]);
    expect(m.get(P)).toEqual({ id: 'b', uid: null, offAir: false, review: true });
  });

  it('does not flag an off-air cut older than the film on show', () => {
    const m = pickFilms([
      {
        id: 'c',
        placeId: P,
        status: 'ready',
        created_at: OFF_AIR_AT,
        updated_at: '2026-12-01T00:00:00Z',
      },
      {
        id: 'b',
        placeId: P,
        status: 'ready',
        created_at: '2026-12-05T00:00:00Z',
        updated_at: '2026-12-05T00:00:00Z',
      },
    ]);
    expect(m.get(P)).toEqual({ id: 'b', uid: null, offAir: false, review: false });
  });

  it('falls back to the newest off-air cut when nothing is on show', () => {
    const m = pickFilms([
      {
        id: 'x',
        placeId: P,
        status: 'ready',
        created_at: OFF_AIR_AT,
        updated_at: '2026-12-01T00:00:00Z',
      },
      {
        id: 'y',
        placeId: P,
        status: 'ready',
        created_at: OFF_AIR_AT,
        updated_at: '2026-12-03T00:00:00Z',
      },
    ]);
    expect(m.get(P)).toEqual({ id: 'y', uid: null, offAir: true, review: true });
    expect(pickFilms([]).size).toBe(0);
  });
});
