/**
 * What `/admin/usage` shows, computed from `mobile_events` rows (phase586).
 * Pure: rows in, tables out — the page does the reading.
 *
 * Days are Eastern days. The launch is in Atlanta, and a UTC day would split
 * every evening there across two rows.
 */
import type { Json } from '@/lib/supabase/database.types';

export const USAGE_TIME_ZONE = 'America/New_York';

export interface UsageRow {
  install_id: string;
  type: string;
  /** ISO, from the phone's clock. */
  at: string;
  payload: Json;
}

export interface InstallRow {
  install_id: string;
  first_at: string;
  last_at: string;
  events: number;
  signed_in: boolean;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: USAGE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `2026-12-02`, in Eastern time. */
export function dayKey(at: string | Date): string {
  return dayFormat.format(typeof at === 'string' ? new Date(at) : at);
}

/** The `n` days ending on `today`'s Eastern day, oldest first. */
export function lastDays(n: number, today: Date): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(today.getTime() - i * 86_400_000)));
  // A daylight-saving change can repeat a day; a set keeps each once.
  return [...new Set(out)];
}

export function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

function field(payload: Json, key: string): unknown {
  return payload && typeof payload === 'object' && !Array.isArray(payload)
    ? payload[key]
    : undefined;
}
function num(payload: Json, key: string): number {
  const v = field(payload, key);
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}
function str(payload: Json, key: string): string {
  const v = field(payload, key);
  return typeof v === 'string' ? v : '';
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 ? hi : ((sorted[mid - 1] ?? 0) + hi) / 2;
}

/** How many of a day's new installs came back; null until that can be known. */
export interface Returned {
  back: number;
  of: number;
}

export interface DailyRow {
  day: string;
  /** Installs with any event that day. */
  active: number;
  /** Installs whose first event ever was that day. */
  fresh: number;
  opens: number;
  /** Median minutes in front, per open. */
  minutes: number | null;
  films: number;
  saves: number;
  shares: number;
  /** Of that day's new installs, back the next day. */
  nextDay: Returned | null;
  /** …and back on any of the seven days after. */
  week: Returned | null;
}

export function dailyRows(
  rows: readonly UsageRow[],
  installs: readonly InstallRow[],
  days: readonly string[],
  today: string,
): DailyRow[] {
  const activeByDay = new Map<string, Set<string>>();
  const byDay = new Map<string, UsageRow[]>();
  for (const r of rows) {
    const day = dayKey(r.at);
    const set = activeByDay.get(day) ?? new Set<string>();
    activeByDay.set(day, set.add(r.install_id));
    const list = byDay.get(day) ?? [];
    list.push(r);
    byDay.set(day, list);
  }
  const freshByDay = new Map<string, string[]>();
  for (const i of installs) {
    const day = dayKey(i.first_at);
    freshByDay.set(day, [...(freshByDay.get(day) ?? []), i.install_id]);
  }
  const backOn = (ids: readonly string[], from: string, span: number): Returned | null => {
    // Known once the last day of the span is over.
    if (shiftDay(from, span) >= today) return null;
    let back = 0;
    for (const id of ids) {
      for (let d = 1; d <= span; d++) {
        if (activeByDay.get(shiftDay(from, d))?.has(id)) {
          back += 1;
          break;
        }
      }
    }
    return { back, of: ids.length };
  };

  return days.map((day) => {
    const list = byDay.get(day) ?? [];
    const count = (type: string) => list.filter((r) => r.type === type).length;
    const fresh = freshByDay.get(day) ?? [];
    const minutes = median(
      list
        .filter((r) => r.type === 'app_background')
        .map((r) => num(r.payload, 'activeMs') / 60_000),
    );
    return {
      day,
      active: activeByDay.get(day)?.size ?? 0,
      fresh: fresh.length,
      opens: count('app_open'),
      minutes,
      films: count('film_watch'),
      saves: list.filter((r) => r.type === 'save' && field(r.payload, 'on') === true).length,
      shares: count('share_sent'),
      nextDay: fresh.length ? backOn(fresh, day, 1) : null,
      week: fresh.length ? backOn(fresh, day, 7) : null,
    };
  });
}

export interface FilmRow {
  filmId: string;
  watches: number;
  installs: number;
  /** Median share of the film that ran, 0..1; null when no length was known. */
  share: number | null;
  /** Watches that ran at least 90% of it. */
  finished: number;
}

export function filmRows(rows: readonly UsageRow[]): FilmRow[] {
  const byFilm = new Map<string, UsageRow[]>();
  for (const r of rows) {
    if (r.type !== 'film_watch') continue;
    const id = str(r.payload, 'filmId');
    if (!id) continue;
    byFilm.set(id, [...(byFilm.get(id) ?? []), r]);
  }
  return [...byFilm.entries()]
    .map(([filmId, list]) => {
      const shares = list
        .filter((r) => num(r.payload, 'durationMs') > 0)
        .map((r) => {
          const full = num(r.payload, 'durationMs');
          // A loop adds whole runs; one watch cannot count for more than one.
          return Math.min(1, num(r.payload, 'playedMs') / full);
        });
      return {
        filmId,
        watches: list.length,
        installs: new Set(list.map((r) => r.install_id)).size,
        share: median(shares),
        finished: shares.filter((s) => s >= 0.9).length,
      };
    })
    .sort((a, b) => b.watches - a.watches || a.filmId.localeCompare(b.filmId));
}

export interface FunnelStep {
  label: string;
  installs: number;
}

/** How far the given installs got, each step counted on its own. */
export function funnel(rows: readonly UsageRow[], ids: ReadonlySet<string>): FunnelStep[] {
  const did = (test: (r: UsageRow) => boolean) =>
    new Set(rows.filter((r) => ids.has(r.install_id) && test(r)).map((r) => r.install_id)).size;
  const page = (r: UsageRow, prefix: string) =>
    r.type === 'screen_view' && str(r.payload, 'path').startsWith(prefix);
  return [
    { label: 'New installs', installs: ids.size },
    { label: 'Swiped a card', installs: did((r) => r.type === 'swipe') },
    {
      label: 'Watched 10 s of a film',
      installs: did((r) => r.type === 'film_watch' && num(r.payload, 'playedMs') >= 10_000),
    },
    {
      label: 'Opened a community or city page',
      installs: did((r) => page(r, '/community/') || page(r, '/city/')),
    },
    { label: 'Searched', installs: did((r) => r.type === 'search') },
    {
      label: 'Saved a place',
      installs: did((r) => r.type === 'save' && field(r.payload, 'on') === true),
    },
    { label: 'Shared a link', installs: did((r) => r.type === 'share_sent') },
    {
      label: 'Signed in',
      installs: did((r) => r.type === 'auth' && field(r.payload, 'ok') === true),
    },
  ];
}

export interface SearchRow {
  q: string;
  installs: number;
  /** Cities + communities found — the places a buyer asks for. */
  places: number;
}

/**
 * What people searched for, each query once per install. The app searches as
 * the buyer types, so "vic", "vick", "vickery" arrive as three events: a query
 * the same install's next one extends is dropped.
 */
export function searchRows(rows: readonly UsageRow[]): SearchRow[] {
  const byInstall = new Map<string, UsageRow[]>();
  for (const r of rows) {
    if (r.type === 'search')
      byInstall.set(r.install_id, [...(byInstall.get(r.install_id) ?? []), r]);
  }
  const found = new Map<string, { installs: Set<string>; places: number }>();
  for (const [install, list] of byInstall) {
    list.sort((a, b) => a.at.localeCompare(b.at));
    list.forEach((r, i) => {
      const q = str(r.payload, 'q').toLowerCase();
      const next = list[i + 1];
      if (!q || (next && str(next.payload, 'q').toLowerCase().startsWith(q))) return;
      const entry = found.get(q) ?? { installs: new Set<string>(), places: 0 };
      found.set(q, entry);
      entry.installs.add(install);
      entry.places = num(r.payload, 'cities') + num(r.payload, 'communities');
    });
  }
  return [...found.entries()]
    .map(([q, e]) => ({ q, installs: e.installs.size, places: e.places }))
    .sort((a, b) => a.places - b.places || b.installs - a.installs || a.q.localeCompare(b.q));
}

/** One line of an install's timeline, in words. */
export function describeEvent(r: UsageRow): string {
  const p = r.payload;
  const seconds = (key: string) => `${Math.round(num(p, key) / 1000)} s`;
  switch (r.type) {
    case 'app_open':
      return `Opened the app${field(p, 'cold') === true ? '' : ' again'}${
        str(p, 'updateId') ? '' : ' (store bundle)'
      }`;
    case 'app_background':
      return `Put the app away after ${seconds('activeMs')}`;
    case 'screen_view':
      return `Page ${str(p, 'path')}`;
    case 'link_open':
      return `Came in by link ${str(p, 'path')}`;
    case 'film_watch':
      return `Watched ${seconds('playedMs')} of ${seconds('durationMs')} — ${str(p, 'filmId')}${
        num(p, 'loops') ? ` (looped ${num(p, 'loops')}×)` : ''
      }`;
    case 'swipe':
      return str(p, 'answer')
        ? `Answered ${str(p, 'cardId')}: "${str(p, 'answer')}"`
        : `Swiped ${str(p, 'verdict') === 'R' ? 'right' : 'left'} on ${str(p, 'cardId')}`;
    case 'role_pick':
      return `Said they are ${str(p, 'role') === 'agent' ? 'an agent' : 'a buyer'}`;
    case 'explore_tap':
      return `Tapped Explore on ${str(p, 'cardId')}`;
    case 'save':
      return `${field(p, 'on') === true ? 'Saved' : 'Unsaved'} ${str(p, 'kind')} ${str(p, 'id')}`;
    case 'share':
      return `Opened the share sheet for ${str(p, 'kind')} ${str(p, 'target')}`;
    case 'share_sent':
      return `Shared ${str(p, 'kind')} ${str(p, 'target')}`;
    case 'search':
      return `Searched "${str(p, 'q')}" — ${num(p, 'cities') + num(p, 'communities')} places`;
    case 'tutorial_end': {
      const which = str(p, 'page') === 'search' ? 'the Search tutorial' : 'the tutorial';
      return field(p, 'skipped') === true
        ? `Skipped ${which} at step ${num(p, 'step') + 1} of ${num(p, 'steps')}`
        : `Finished ${which}`;
    }
    case 'auth':
      return `${str(p, 'mode')} with ${str(p, 'method')} — ${field(p, 'ok') === true ? 'ok' : 'failed'}`;
    default:
      return r.type;
  }
}
