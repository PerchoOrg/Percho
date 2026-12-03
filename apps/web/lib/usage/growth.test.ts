import { describe, expect, it } from 'vitest';
import { activeIn, activeSeries, cohortRows, retentionCurve, share, weekStart } from './growth';

// Noon Eastern, so a row's Eastern day is the day in its name.
const at = (day: string) => `${day}T17:00:00.000Z`;
const seen = (install_id: string, day: string) => ({ install_id, at: at(day) });
const installed = (install_id: string, day: string) => ({ install_id, first_at: at(day) });

describe('activeSeries', () => {
  const rows = [
    seen('a', '2026-11-01'),
    seen('a', '2026-11-20'),
    seen('b', '2026-11-25'),
    seen('a', '2026-11-26'),
    seen('a', '2026-11-26'),
    seen('c', '2026-11-26'),
  ];

  it('counts a person once a day, a week and a month', () => {
    const [point] = activeSeries(rows, ['2026-11-26']);
    expect(point).toEqual({ day: '2026-11-26', dau: 2, wau: 3, mau: 3 });
  });

  it('lets a week run out', () => {
    const [point] = activeSeries(rows, ['2026-12-02']);
    // The 26th is seven days back from Dec 2: the 7 days are Nov 26 – Dec 2.
    expect(point).toMatchObject({ dau: 0, wau: 2, mau: 3 });
    expect(activeSeries(rows, ['2026-12-03'])[0]).toMatchObject({ wau: 0, mau: 3 });
  });

  it('is zero on a day with nobody', () => {
    expect(activeSeries([], ['2026-11-26'])).toEqual([
      { day: '2026-11-26', dau: 0, wau: 0, mau: 0 },
    ]);
  });
});

describe('activeIn', () => {
  it('counts distinct people over the days asked for', () => {
    const rows = [seen('a', '2026-11-25'), seen('a', '2026-11-26'), seen('b', '2026-11-30')];
    expect(activeIn(rows, ['2026-11-25', '2026-11-26'])).toBe(1);
    expect(activeIn(rows, ['2026-11-26', '2026-11-30'])).toBe(2);
  });
});

describe('retentionCurve', () => {
  const installs = [
    installed('a', '2026-11-20'),
    installed('b', '2026-11-20'),
    installed('c', '2026-11-28'),
  ];
  const rows = [
    seen('a', '2026-11-20'),
    seen('b', '2026-11-20'),
    seen('a', '2026-11-21'),
    seen('a', '2026-11-27'),
    seen('c', '2026-11-28'),
    seen('c', '2026-11-29'),
  ];

  it('is everyone on day 0 and the people back on each day after', () => {
    const curve = retentionCurve(rows, installs, '2026-12-01', 7);
    expect(curve[0]).toEqual({ day: 0, back: 3, of: 3 });
    expect(curve[1]).toEqual({ day: 1, back: 2, of: 3 });
    expect(curve[2]).toEqual({ day: 2, back: 0, of: 3 });
    // Day 7 is Nov 27 for a and b; for c it is Dec 5, which has not come.
    expect(curve[7]).toEqual({ day: 7, back: 1, of: 2 });
  });

  it('leaves out a day that is not over', () => {
    const curve = retentionCurve(rows, [installed('c', '2026-11-28')], '2026-11-30', 7);
    // Day 2 is Nov 30 — today — so the curve stops at day 1.
    expect(curve.map((p) => p.day)).toEqual([0, 1]);
  });

  it('is empty with no installs', () => {
    expect(retentionCurve([], [], '2026-12-01')).toEqual([]);
  });
});

describe('weekStart', () => {
  it('is the Monday of the week', () => {
    expect(weekStart('2026-12-02')).toBe('2026-11-30');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
  });
});

describe('cohortRows', () => {
  const installs = [
    installed('a', '2026-11-02'),
    installed('b', '2026-11-04'),
    installed('c', '2026-11-24'),
  ];
  const rows = [seen('a', '2026-11-10'), seen('b', '2026-11-20'), seen('a', '2026-11-30')];

  it('groups by install week, newest first', () => {
    const out = cohortRows(rows, installs, '2026-12-03');
    expect(out.map((r) => [r.week, r.size])).toEqual([
      ['2026-11-23', 1],
      ['2026-11-02', 2],
    ]);
  });

  it('counts each person in the weeks after their own first day', () => {
    const [, first] = cohortRows(rows, installs, '2026-12-07');
    // a: back in week 1 (day 8) and week 4 (day 28). b: back in week 2 (day 16).
    expect(first?.weeks).toEqual([
      { back: 1, of: 2 },
      { back: 1, of: 2 },
      { back: 0, of: 2 },
      // a's week 4 ended Dec 6; b's ends Dec 8, which has not come.
      { back: 1, of: 1 },
    ]);
  });

  it('is null for a week nobody has finished', () => {
    const [newest] = cohortRows(rows, installs, '2026-12-03');
    // c installed Nov 24: week 1 ends Dec 7.
    expect(newest?.weeks).toEqual([null, null, null, null]);
  });
});

describe('share', () => {
  it('is null of nobody', () => {
    expect(share(0, 0)).toBeNull();
    expect(share(2, 8)).toBe(0.25);
  });
});
