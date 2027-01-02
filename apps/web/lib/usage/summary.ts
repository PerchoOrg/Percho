import type { Json } from '@/lib/supabase/database.types';
/**
 * What `/admin/usage` shows, computed from `mobile_events` rows (phase586).
 * Pure: rows in, tables out — the page does the reading.
 *
 * Days are Eastern days. The launch is in Atlanta, and a UTC day would split
 * every evening there across two rows.
 */
import { editDistance } from '@percho/shared/fuzzy-name';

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
      // Less those the app made itself, starting over for an update (phase1654).
      opens:
        count('app_open') -
        list.filter((r) => r.type === 'app_open' && field(r.payload, 'updated') === true).length,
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

/**
 * How films were gone through (phase1685): of the watches that say how far the
 * film got — an app from that phase on — how many turned a picture by a tap,
 * touched the bar or stopped it (held it, or its button, phase1687), and how far they got by any of it.
 */
export interface SkimSummary {
  /** Every watch of a film on the feed. */
  watches: number;
  /** Those that say how far the film got: what the rest are counted out of. */
  counted: number;
  turned: number;
  /** The middle number of pictures turned, among those who turned any. */
  turnsEach: number | null;
  touchedBar: number;
  held: number;
  pastHalf: number;
  toEnd: number;
}

export function skimSummary(rows: readonly UsageRow[]): SkimSummary {
  const feed = rows.filter((r) => r.type === 'film_watch' && str(r.payload, 'surface') === 'feed');
  const counted = feed.filter((r) => typeof field(r.payload, 'reachedMs') === 'number');
  const turns = (r: UsageRow) => num(r.payload, 'turns') + num(r.payload, 'backs');
  const got = (r: UsageRow) => {
    const full = num(r.payload, 'durationMs');
    return full > 0 ? num(r.payload, 'reachedMs') / full : 0;
  };
  const turned = counted.filter((r) => turns(r) > 0);
  return {
    watches: feed.length,
    counted: counted.length,
    turned: turned.length,
    turnsEach: median(turned.map(turns)),
    touchedBar: counted.filter((r) => num(r.payload, 'drags') > 0).length,
    held: counted.filter((r) => num(r.payload, 'holds') + num(r.payload, 'pauses') > 0).length,
    pastHalf: counted.filter((r) => got(r) >= 0.5).length,
    toEnd: counted.filter((r) => got(r) >= 0.9).length,
  };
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

export interface EmptySearch {
  /** As typed the last time, lower-cased. */
  q: string;
  people: number;
  times: number;
  lastAt: string;
  /** Schools the words did find: "lambert high" was answered, "hawthorn" was not. */
  schools: number;
}

/** Typing goes on within this long; a word typed again later is a new search. */
const SAME_SEARCH_MS = 2 * 60_000;

/** Whether `next` is the same words typed on, taken back, or put right by a letter or two. */
function carriesOn(q: string, next: string): boolean {
  if (next.startsWith(q) || q.startsWith(next)) return true;
  return q.length >= 5 && editDistance(q, next) <= 2;
}

/**
 * The searches that found no city and no community (phase1283), each query
 * once however many typed it, latest first. The app searches as the buyer
 * types, so "vic", "vick", "vickery" arrive as three events: only what a
 * person ended on is their search.
 */
export function emptySearches(rows: readonly UsageRow[]): EmptySearch[] {
  const byPerson = new Map<string, UsageRow[]>();
  for (const r of rows) {
    if (r.type === 'search') byPerson.set(r.install_id, [...(byPerson.get(r.install_id) ?? []), r]);
  }
  const typed = (r: UsageRow) => str(r.payload, 'q').trim().toLowerCase();
  const found = new Map<string, EmptySearch & { who: Set<string> }>();
  for (const [person, list] of byPerson) {
    list.sort((a, b) => a.at.localeCompare(b.at));
    list.forEach((r, i) => {
      const q = typed(r);
      if (!q || num(r.payload, 'cities') + num(r.payload, 'communities') > 0) return;
      const next = list[i + 1];
      if (
        next &&
        Date.parse(next.at) - Date.parse(r.at) < SAME_SEARCH_MS &&
        carriesOn(q, typed(next))
      )
        return;
      const entry = found.get(q) ?? {
        q,
        people: 0,
        times: 0,
        lastAt: r.at,
        schools: 0,
        who: new Set<string>(),
      };
      found.set(q, entry);
      entry.who.add(person);
      entry.people = entry.who.size;
      entry.times += 1;
      entry.schools = Math.max(entry.schools, num(r.payload, 'schools'));
      if (r.at > entry.lastAt) entry.lastAt = r.at;
    });
  }
  return [...found.values()]
    .map(({ who: _, ...e }) => e)
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** One line of an install's timeline, in words. */
export function describeEvent(r: UsageRow): string {
  const p = r.payload;
  const seconds = (key: string) => `${Math.round(num(p, key) / 1000)} s`;
  switch (r.type) {
    case 'app_open':
      if (field(p, 'updated') === true) return 'Took the new version by itself';
      return `Opened the app${field(p, 'cold') === true ? '' : ' again'}${
        str(p, 'updateId') ? '' : ' (store bundle)'
      }`;
    case 'app_background':
      return `Put the app away after ${seconds('activeMs')}`;
    case 'screen_view':
      return `Page ${str(p, 'path')}`;
    case 'link_open':
      return `Came in by link ${str(p, 'path')}`;
    case 'film_watch': {
      // How it was gone through beside watching (phase1685).
      const did = [
        num(p, 'turns') ? `turned ${num(p, 'turns')} on` : '',
        num(p, 'backs') ? `${num(p, 'backs')} back` : '',
        num(p, 'drags') ? `touched the bar ${num(p, 'drags')}×` : '',
        num(p, 'holds') ? `held it ${num(p, 'holds')}×` : '',
        num(p, 'pauses') ? `paused it ${num(p, 'pauses')}×` : '',
        num(p, 'loops') ? `looped ${num(p, 'loops')}×` : '',
      ].filter(Boolean);
      return `Watched ${seconds('playedMs')} of ${seconds('durationMs')} — ${str(p, 'filmId')}${
        did.length > 0 ? ` (${did.join(', ')})` : ''
      }`;
    }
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
      return `${str(p, 'mode')} with ${str(p, 'method')} — ${
        field(p, 'ok') === true ? 'ok' : str(p, 'why') || 'failed'
      }`;
    case 'app_error':
      return `${field(p, 'fatal') === true ? 'The app went down' : 'A page broke'}: ${str(p, 'message')}`;
    default:
      return r.type;
  }
}
