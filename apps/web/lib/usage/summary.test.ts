import { describe, expect, it } from 'vitest';
import {
  type InstallRow,
  type UsageRow,
  dailyRows,
  dayKey,
  describeEvent,
  emptySearches,
  filmRows,
  funnel,
  lastDays,
  median,
  skimSummary,
} from './summary';

function ev(
  install_id: string,
  type: string,
  at: string,
  payload: Record<string, unknown> = {},
): UsageRow {
  return { install_id, type, at, payload: payload as UsageRow['payload'] };
}
function install(install_id: string, first_at: string): InstallRow {
  return { install_id, first_at, last_at: first_at, events: 1, signed_in: false };
}

describe('dayKey', () => {
  it('is the Eastern day, so an Atlanta evening stays on its own date', () => {
    // 01:30 UTC on the 3rd is 20:30 on the 2nd in Atlanta.
    expect(dayKey('2026-12-03T01:30:00Z')).toBe('2026-12-02');
    expect(dayKey('2026-12-03T06:00:00Z')).toBe('2026-12-03');
  });
});

describe('lastDays', () => {
  it('ends on today, oldest first', () => {
    expect(lastDays(3, new Date('2026-12-03T18:00:00Z'))).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]);
  });
});

describe('median', () => {
  it('is null for nothing and the middle otherwise', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('dailyRows', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03'];
  const rows = [
    ev('a', 'app_open', '2026-12-01T15:00:00Z'),
    ev('a', 'app_background', '2026-12-01T15:04:00Z', { activeMs: 240_000 }),
    ev('a', 'film_watch', '2026-12-01T15:02:00Z', {
      filmId: 'x',
      playedMs: 5000,
      durationMs: 10_000,
    }),
    ev('a', 'save', '2026-12-01T15:03:00Z', { on: true }),
    ev('a', 'save', '2026-12-01T15:03:30Z', { on: false }),
    ev('b', 'app_open', '2026-12-01T16:00:00Z'),
    // Started over for an update by the app itself: no one opened it.
    ev('b', 'app_open', '2026-12-01T16:30:00Z', { cold: false, updated: true }),
    ev('a', 'app_open', '2026-12-02T15:00:00Z'),
  ];
  const installs = [install('a', '2026-12-01T15:00:00Z'), install('b', '2026-12-01T16:00:00Z')];

  it('counts each day and who came back the day after', () => {
    const [first, second, third] = dailyRows(rows, installs, days, '2026-12-03');
    expect(first).toMatchObject({
      active: 2,
      fresh: 2,
      opens: 2,
      minutes: 4,
      films: 1,
      saves: 1,
      nextDay: { back: 1, of: 2 },
    });
    expect(second).toMatchObject({ active: 1, fresh: 0, nextDay: null });
    expect(third).toMatchObject({ active: 0, minutes: null });
  });

  it('leaves the return rate blank until the day after is over', () => {
    const [first] = dailyRows(rows, installs, days, '2026-12-02');
    expect(first?.nextDay).toBeNull();
    expect(first?.week).toBeNull();
  });
});

describe('skimSummary', () => {
  const watch = (payload: Record<string, unknown>) =>
    ev('a', 'film_watch', '2027-01-02T15:00:00Z', {
      filmId: 'x',
      surface: 'feed',
      playedMs: 4000,
      durationMs: 80_000,
      ...payload,
    });

  it('counts how films were gone through, out of the watches that say how far they got', () => {
    const rows = [
      // An app before phase1685: no place reached, so not counted.
      watch({}),
      watch({ reachedMs: 4000 }),
      watch({ reachedMs: 45_000, turns: 9, backs: 1 }),
      watch({ reachedMs: 79_000, turns: 21, holds: 1 }),
      watch({ reachedMs: 60_000, drags: 2, pauses: 1 }),
      // A film on a place's own page is another matter.
      watch({ surface: 'page', reachedMs: 80_000, turns: 3 }),
    ];
    expect(skimSummary(rows)).toEqual({
      watches: 5,
      counted: 4,
      turned: 2,
      turnsEach: 15.5,
      touchedBar: 1,
      held: 2,
      pastHalf: 3,
      toEnd: 1,
    });
  });

  it('is all noughts with nothing watched', () => {
    expect(skimSummary([])).toEqual({
      watches: 0,
      counted: 0,
      turned: 0,
      turnsEach: null,
      touchedBar: 0,
      held: 0,
      pastHalf: 0,
      toEnd: 0,
    });
  });
});

describe('filmRows', () => {
  it('gives each film its watches, viewers and how much of it ran', () => {
    const rows = [
      ev('a', 'film_watch', '2026-12-01T15:00:00Z', {
        filmId: 'x',
        playedMs: 9500,
        durationMs: 10_000,
      }),
      ev('b', 'film_watch', '2026-12-01T15:00:00Z', {
        filmId: 'x',
        playedMs: 25_000,
        durationMs: 10_000,
      }),
      ev('b', 'film_watch', '2026-12-01T15:01:00Z', {
        filmId: 'x',
        playedMs: 2000,
        durationMs: 10_000,
      }),
      ev('a', 'film_watch', '2026-12-01T15:02:00Z', { filmId: 'y', playedMs: 3000, durationMs: 0 }),
    ];
    expect(filmRows(rows)).toEqual([
      { filmId: 'x', watches: 3, installs: 2, share: 0.95, finished: 2 },
      { filmId: 'y', watches: 1, installs: 1, share: null, finished: 0 },
    ]);
  });
});

describe('funnel', () => {
  it('counts only the given installs, each step on its own', () => {
    const rows = [
      ev('a', 'swipe', '2026-12-01T15:00:00Z'),
      ev('a', 'screen_view', '2026-12-01T15:01:00Z', { path: '/community/vickery' }),
      ev('a', 'film_watch', '2026-12-01T15:02:00Z', { playedMs: 4000 }),
      ev('old', 'swipe', '2026-12-01T15:00:00Z'),
    ];
    const steps = Object.fromEntries(
      funnel(rows, new Set(['a', 'b'])).map((s) => [s.label, s.installs]),
    );
    expect(steps).toMatchObject({
      'New installs': 2,
      'Swiped a card': 1,
      'Watched 10 s of a film': 0,
      'Opened a community or city page': 1,
    });
  });
});

describe('emptySearches', () => {
  const none = { cities: 0, communities: 0 };
  it('keeps what a person ended on, not the words typed on the way', () => {
    const rows = [
      ev('a', 'search', '2026-12-04T00:33:46Z', { q: 'River', communities: 4 }),
      ev('a', 'search', '2026-12-04T00:33:54Z', { q: 'RiverWalk', ...none }),
      ev('a', 'search', '2026-12-04T00:34:12Z', { q: 'RiverWalk Johns Creek', ...none }),
    ];
    expect(emptySearches(rows).map((s) => s.q)).toEqual(['riverwalk johns creek']);
  });

  it('drops a misspelling the person put right', () => {
    const rows = [
      ev('a', 'search', '2026-12-03T23:41:05Z', { q: 'harvesr', ...none }),
      ev('a', 'search', '2026-12-03T23:41:08Z', { q: 'harvesr Past', ...none }),
      ev('a', 'search', '2026-12-03T23:41:12Z', { q: 'harve', communities: 1 }),
      ev('a', 'search', '2026-12-03T23:41:13Z', { q: 'harvest', communities: 1 }),
      ev('b', 'search', '2026-12-03T23:41:05Z', { q: 'harvesr', ...none }),
      ev('b', 'search', '2026-12-03T23:41:09Z', { q: 'harvest', communities: 1 }),
    ];
    expect(emptySearches(rows)).toEqual([]);
  });

  it('counts people and times apart, latest first, and keeps the schools found', () => {
    const rows = [
      ev('a', 'search', '2026-12-04T02:25:45Z', { q: 'Tucker', ...none, schools: 3 }),
      ev('a', 'search', '2026-12-04T16:11:30Z', { q: 'Tucker', ...none, schools: 3 }),
      ev('b', 'search', '2026-12-05T10:00:00Z', { q: 'tucker', ...none, schools: 3 }),
      ev('b', 'search', '2026-12-15T01:58:47Z', { q: 'Dove Lake', ...none }),
    ];
    expect(emptySearches(rows)).toEqual([
      { q: 'dove lake', people: 1, times: 1, lastAt: '2026-12-15T01:58:47Z', schools: 0 },
      { q: 'tucker', people: 2, times: 3, lastAt: '2026-12-05T10:00:00Z', schools: 3 },
    ]);
  });
});

describe('describeEvent', () => {
  it('reads as a line a person can follow', () => {
    expect(
      describeEvent(
        ev('a', 'film_watch', '2026-12-01T15:00:00Z', {
          filmId: 'community/vickery',
          playedMs: 12_400,
          durationMs: 61_000,
        }),
      ),
    ).toBe('Watched 12 s of 61 s — community/vickery');
    expect(describeEvent(ev('a', 'something_new', '2026-12-01T15:00:00Z'))).toBe('something_new');
  });
});
