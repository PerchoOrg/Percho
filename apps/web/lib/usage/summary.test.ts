import { describe, expect, it } from 'vitest';
import {
  type InstallRow,
  type UsageRow,
  dailyRows,
  dayKey,
  describeEvent,
  filmRows,
  funnel,
  lastDays,
  median,
  searchRows,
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

describe('searchRows', () => {
  it('keeps the finished query, not the prefixes typed on the way, empty ones first', () => {
    const rows = [
      ev('a', 'search', '2026-12-01T15:00:00Z', { q: 'vic', communities: 4 }),
      ev('a', 'search', '2026-12-01T15:00:01Z', { q: 'vickery', communities: 1 }),
      ev('a', 'search', '2026-12-01T15:01:00Z', { q: 'harlow west' }),
      ev('b', 'search', '2026-12-01T16:00:00Z', { q: 'Harlow West' }),
    ];
    expect(searchRows(rows)).toEqual([
      { q: 'harlow west', installs: 2, places: 0 },
      { q: 'vickery', installs: 1, places: 1 },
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
