/**
 * The growth figures on the admin Dashboard (phase608): daily, weekly and
 * monthly active people, how many of the people who install come back, and
 * the handful of headline numbers with the stretch before to compare with.
 *
 * Owner 2026-12-03, on the Dashboard mock: 「需要再加dau wau retention active
 * users等基本的 graphs」. Pure, like `summary.ts`: rows in, series out. "Active"
 * is the same thing everywhere on the page — an install with any event that
 * Eastern day — and "a person" is an install, since most people never sign in.
 */

import { dayKey, shiftDay } from './summary';

interface Seen {
  install_id: string;
  at: string;
}
interface Installed {
  install_id: string;
  first_at: string;
}

/** Eastern day → the installs with an event that day. */
export function activeByDay(rows: readonly Seen[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    const day = dayKey(r.at);
    const set = out.get(day) ?? new Set<string>();
    out.set(day, set.add(r.install_id));
  }
  return out;
}

export interface ActivePoint {
  day: string;
  /** Active that day. */
  dau: number;
  /** Active on any of the 7 days ending that day. */
  wau: number;
  /** Active on any of the 30 days ending that day. */
  mau: number;
}

/**
 * DAU / WAU / MAU for each of `days`. The rows must reach 29 days back from
 * the first of them, or its month is short.
 */
export function activeSeries(rows: readonly Seen[], days: readonly string[]): ActivePoint[] {
  const byDay = activeByDay(rows);
  const within = (day: string, span: number) => {
    const ids = new Set<string>();
    for (let d = 0; d < span; d++) {
      for (const id of byDay.get(shiftDay(day, -d)) ?? []) ids.add(id);
    }
    return ids.size;
  };
  return days.map((day) => ({
    day,
    dau: byDay.get(day)?.size ?? 0,
    wau: within(day, 7),
    mau: within(day, 30),
  }));
}

/** How many distinct installs had an event on any of `days`. */
export function activeIn(rows: readonly Seen[], days: readonly string[]): number {
  const wanted = new Set(days);
  const ids = new Set<string>();
  for (const r of rows) if (wanted.has(dayKey(r.at))) ids.add(r.install_id);
  return ids.size;
}

export interface RetentionPoint {
  /** Days after the install's first day; 0 is that day. */
  day: number;
  /** Installs active on exactly that day… */
  back: number;
  /** …of those for whom that day is already over. */
  of: number;
}

/**
 * Day-N retention over every install: of the people whose Nth day after
 * installing has passed, how many used the app on that day. Day 0 is everyone.
 * A day nobody has reached yet is left out, so the curve ends where the data
 * does rather than falling to zero.
 */
export function retentionCurve(
  rows: readonly Seen[],
  installs: readonly Installed[],
  today: string,
  maxDay = 14,
): RetentionPoint[] {
  const byDay = activeByDay(rows);
  const out: RetentionPoint[] = [];
  for (let n = 0; n <= maxDay; n++) {
    let back = 0;
    let of = 0;
    for (const i of installs) {
      const day = shiftDay(dayKey(i.first_at), n);
      if (day >= today) continue;
      of += 1;
      if (n === 0 || byDay.get(day)?.has(i.install_id)) back += 1;
    }
    if (of === 0) break;
    out.push({ day: n, back, of });
  }
  return out;
}

/** Monday of the week `day` is in. */
export function weekStart(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return shiftDay(day, -((dow + 6) % 7));
}

export interface CohortRow {
  /** Monday of the week these people installed. */
  week: string;
  size: number;
  /**
   * Week 1, 2, … after their own install day: how many used the app in that
   * week, of those for whom it is over. Null where it is not over for anyone.
   */
  weeks: ({ back: number; of: number } | null)[];
}

/**
 * Installs grouped by the week they arrived, newest first, and how many of
 * each group were still using the app one, two, three and four weeks on. Week
 * N is days 7N–7N+6 counted from each person's own first day.
 */
export function cohortRows(
  rows: readonly Seen[],
  installs: readonly Installed[],
  today: string,
  weeks = 4,
  cohorts = 8,
): CohortRow[] {
  const byDay = activeByDay(rows);
  const groups = new Map<string, Installed[]>();
  for (const i of installs) {
    const week = weekStart(dayKey(i.first_at));
    groups.set(week, [...(groups.get(week) ?? []), i]);
  }
  return [...groups.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, cohorts)
    .map(([week, members]) => ({
      week,
      size: members.length,
      weeks: Array.from({ length: weeks }, (_, w) => {
        let back = 0;
        let of = 0;
        for (const m of members) {
          const first = dayKey(m.first_at);
          // Over once its last day is.
          if (shiftDay(first, 7 * (w + 1) + 6) >= today) continue;
          of += 1;
          for (let d = 7 * (w + 1); d <= 7 * (w + 1) + 6; d++) {
            if (byDay.get(shiftDay(first, d))?.has(m.install_id)) {
              back += 1;
              break;
            }
          }
        }
        return of ? { back, of } : null;
      }),
    }));
}

/** `2 of 9` as a share, or null when there is nobody to take a share of. */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}
