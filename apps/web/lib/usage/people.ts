/**
 * What each person did, for `/admin/people` (phase1264; owner 2026-12-24:
 * 「扩展到buyer and agents，包括overview and individual by search 分析用户的行为」).
 * Pure, like `summary.ts`: `mobile_events` rows in, people out — the reads are
 * in `people-read.ts`.
 *
 * The Dashboard counts everyone together; this is the same events one person
 * at a time, and what they have in common: how far each got, which places
 * held them, what they said they want.
 *
 * A person is an account where there is one, whichever phones it was on, and
 * a phone where nobody signed in.
 */
import { type UsageRow, dayKey, median } from './summary';

export interface PersonRow extends UsageRow {
  /** The account signed in when it was sent. `install_id` is the phone. */
  user_id: string | null;
}

function field(r: UsageRow, key: string): unknown {
  const p = r.payload;
  return p && typeof p === 'object' && !Array.isArray(p) ? p[key] : undefined;
}
const str = (r: UsageRow, key: string): string => {
  const v = field(r, key);
  return typeof v === 'string' ? v : '';
};
const num = (r: UsageRow, key: string): number => {
  const v = field(r, key);
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
};

// ─── who ───────────────────────────────────────────────────────────────────

/**
 * Whose each row is: the account that sent it; signed out, the account most
 * used on that phone; on a phone nobody signed in on, the phone. Rows from
 * before a sign-in so join the person who signed in.
 */
export function ownerOf(
  rows: ReadonlyArray<Pick<PersonRow, 'install_id' | 'user_id'>>,
): (row: Pick<PersonRow, 'install_id' | 'user_id'>) => string {
  const used = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!r.user_id) continue;
    const on = used.get(r.install_id) ?? new Map<string, number>();
    on.set(r.user_id, (on.get(r.user_id) ?? 0) + 1);
    used.set(r.install_id, on);
  }
  const main = new Map(
    [...used].map(([phone, on]) => [phone, [...on].sort((a, b) => b[1] - a[1])[0]?.[0] ?? phone]),
  );
  return (r) => r.user_id ?? main.get(r.install_id) ?? r.install_id;
}

// ─── places ────────────────────────────────────────────────────────────────

export interface Place {
  /** One key a place, however the app named it. */
  key: string;
  kind: 'community' | 'city' | 'home';
  name: string;
  /** The city it is in; a city's own name for a city. */
  city: string | null;
}
/** A place by the name an event gave it (`refOf`); null for one no longer there. */
export type PlaceBook = (ref: string) => Place | null;

/**
 * The place an event is about, as the app wrote it: a row's id, or
 * `community/<slug>`, `city/<slug>`, `slug/<either>`. Null for an event about
 * none.
 */
export function refOf(r: UsageRow): string | null {
  const id = (v: string) => (v ? v.replace(/^area-city:/, 'city/') : null);
  switch (r.type) {
    case 'film_watch':
      return id(str(r, 'filmId'));
    case 'swipe':
      return str(r, 'cardType') === 'tradeoff' ? null : id(str(r, 'cardId'));
    case 'explore_tap':
      return id(str(r, 'cardId'));
    case 'explore_open':
      return id(str(r, 'listingId'));
    case 'save':
      return id(str(r, 'id'));
    case 'facts_open':
      return str(r, 'place') ? `community/${str(r, 'place')}` : null;
    case 'share_sent': {
      const target = str(r, 'target');
      if (!target) return null;
      const kind = str(r, 'kind');
      return kind === 'community' || kind === 'city' ? `${kind}/${target}` : target;
    }
    case 'screen_view': {
      const [, screen, of] = str(r, 'path').split(/[/?]/);
      if (!of) return null;
      if (screen === 'community' || screen === 'city') return `${screen}/${of}`;
      if (screen === 'listing') return of;
      if (screen === 'around') return /^[0-9a-f-]{36}$/.test(of) ? of : `slug/${of}`;
      return null;
    }
    default:
      return null;
  }
}

/** What one person did with one place. */
export interface Interest {
  place: Place;
  watches: number;
  /** The most of its film that ran in one go, 0..1. */
  watched: number;
  /** Times its page, facts or surroundings were opened. */
  opened: number;
  saved: boolean;
  shared: boolean;
  /** For ordering only: a save weighs four, a share three, a page two, a film what of it ran. */
  weight: number;
}

/** The places one person's rows are about, what held them first. `savedToo` are saves known from elsewhere. */
export function interests(
  rows: readonly UsageRow[],
  book: PlaceBook,
  savedToo: readonly Place[] = [],
): Interest[] {
  const of = new Map<string, Interest>();
  const at = (place: Place): Interest => {
    const found = of.get(place.key);
    if (found) return found;
    const made: Interest = {
      place,
      watches: 0,
      watched: 0,
      opened: 0,
      saved: false,
      shared: false,
      weight: 0,
    };
    of.set(place.key, made);
    return made;
  };
  for (const r of [...rows].sort((a, b) => a.at.localeCompare(b.at))) {
    const ref = refOf(r);
    const place = ref && book(ref);
    if (!place) continue;
    const i = at(place);
    if (r.type === 'film_watch') {
      i.watches += 1;
      const full = num(r, 'durationMs');
      // A loop adds whole runs; one watch cannot count for more than one.
      if (full > 0) i.watched = Math.max(i.watched, Math.min(1, num(r, 'playedMs') / full));
    } else if (r.type === 'save') i.saved = field(r, 'on') === true;
    else if (r.type === 'share_sent') i.shared = true;
    // Explore's tap and the page it opens are one opening; the page is the one counted.
    else if (r.type !== 'swipe' && r.type !== 'explore_tap') i.opened += 1;
  }
  for (const place of savedToo) at(place).saved = true;
  for (const i of of.values()) {
    i.weight =
      (i.saved ? 4 : 0) +
      (i.shared ? 3 : 0) +
      (i.opened > 0 ? 1 + Math.min(i.opened, 3) / 3 : 0) +
      i.watched;
  }
  return [...of.values()].sort(
    (a, b) =>
      b.weight - a.weight || b.watches - a.watches || a.place.name.localeCompare(b.place.name),
  );
}

// ─── how far ───────────────────────────────────────────────────────────────

/** The steps from opening the app to writing to an agent; each is counted on its own. */
export const STEPS = [
  { key: 'came', words: 'Opened the app' },
  { key: 'watched', words: 'Watched 10 s of a film' },
  { key: 'opened', words: 'Opened a place’s page' },
  { key: 'searched', words: 'Searched' },
  { key: 'kept', words: 'Saved or shared a place' },
  { key: 'joined', words: 'Signed in' },
  { key: 'asked', words: 'Wrote to an agent, or asked for a place' },
] as const;
export type Step = (typeof STEPS)[number]['key'];

/** What the database knows of a person that their events do not say. */
export interface Known {
  /** A sign-in, a save, a message or a request on record. */
  joined: boolean;
  kept: boolean;
  asked: boolean;
}

export function stepsOf(rows: readonly UsageRow[], known: Known): Set<Step> {
  const did = new Set<Step>(['came']);
  for (const r of rows) {
    if (r.type === 'film_watch' && num(r, 'playedMs') >= 10_000) did.add('watched');
    else if (r.type === 'search' || r.type === 'finder_open') did.add('searched');
    else if (r.type === 'share_sent' || (r.type === 'save' && field(r, 'on') === true))
      did.add('kept');
    else if (r.type === 'auth' && field(r, 'ok') === true) did.add('joined');
    else if (r.type === 'explore_open' || r.type === 'facts_open') did.add('opened');
    else if (r.type === 'screen_view' && /^\/(community|city|listing)\//.test(str(r, 'path')))
      did.add('opened');
  }
  if (known.joined) did.add('joined');
  if (known.kept) did.add('kept');
  if (known.asked) did.add('asked');
  return did;
}

/** The furthest a person got, in a word or two — signing in is not a step nearer a home. */
export function furthest(steps: ReadonlySet<Step>): string {
  if (steps.has('asked')) return 'Reached out';
  if (steps.has('kept')) return 'Saved or shared';
  if (steps.has('opened')) return 'Opened places';
  if (steps.has('searched')) return 'Searched';
  if (steps.has('watched')) return 'Watched films';
  return 'Looked in';
}

// ─── when ──────────────────────────────────────────────────────────────────

const GAP_MS = 30 * 60_000;

export interface Visit {
  start: string;
  end: string;
  /** Minutes in front, as the app counted them; else from first act to last. */
  minutes: number;
  rows: UsageRow[];
}

/** A person's visits, newest first: one ends when nothing follows for half an hour. */
export function visits(rows: readonly UsageRow[]): Visit[] {
  const sorted = [...rows].sort((a, b) => a.at.localeCompare(b.at));
  const out: Visit[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && Date.parse(r.at) - Date.parse(last.end) <= GAP_MS) {
      last.rows.push(r);
      last.end = r.at;
    } else out.push({ start: r.at, end: r.at, minutes: 0, rows: [r] });
  }
  for (const v of out) {
    const counted = v.rows.reduce(
      (n, r) => n + (r.type === 'app_background' ? num(r, 'activeMs') : 0),
      0,
    );
    v.minutes = (counted || Date.parse(v.end) - Date.parse(v.start)) / 60_000;
  }
  return out.reverse();
}

// ─── what they said, typed and stopped at ──────────────────────────────────

/** A person's last answer to each question card, by the card's id. */
export function answers(rows: readonly UsageRow[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => a.at.localeCompare(b.at))) {
    if (r.type !== 'swipe' || str(r, 'cardType') !== 'tradeoff') continue;
    const words = str(r, 'answer');
    if (words) out.set(str(r, 'cardId'), words);
  }
  return out;
}

/** What was typed into Search, newest first: a query the next one goes on from is dropped. */
export function searches(rows: readonly UsageRow[]): { at: string; q: string; places: number }[] {
  const typed = rows.filter((r) => r.type === 'search').sort((a, b) => a.at.localeCompare(b.at));
  return typed
    .flatMap((r, i) => {
      const q = str(r, 'q').trim();
      const next = typed[i + 1];
      if (!q || (next && str(next, 'q').toLowerCase().startsWith(q.toLowerCase()))) return [];
      return [{ at: r.at, q, places: num(r, 'cities') + num(r, 'communities') }];
    })
    .reverse();
}

const SCREENS: Record<string, string> = {
  '': 'Feed',
  feed: 'Feed',
  search: 'Search',
  saved: 'Saved',
  you: 'You',
  community: 'A community’s page',
  city: 'A city’s page',
  listing: 'A home’s page',
  around: 'Around a place',
  place: 'A place’s own films',
  auth: 'Sign in',
  welcome: 'Buyer or agent?',
  account: 'Account',
  settings: 'Settings',
  messages: 'Messages',
  ask: 'Writing to an agent',
  agents: 'Finding an agent',
  picks: 'Community Picks, as a client',
  lookup: 'Look up a home',
  feedback: 'Feedback',
  contribute: 'Adding photos',
};

/** A screen in words, from its path; an agent's own tools apart. */
export function screenOf(path: string): string {
  const [, first = '', second = ''] = path.split(/[/?]/);
  if (first === 'agent') {
    if (second === 'picks') return 'Agent: Community Picks';
    // `client-homes` and `client-community` are one page since phase1678, `client-places`.
    if (['clients', 'client-places', 'client-homes', 'client-community'].includes(second))
      return 'Agent: clients';
    if (second === 'join') return 'Agent: signing up';
    if (second === 'spotlights' || second === 'new' || second.length === 36)
      return 'Agent: Spotlights';
    return 'Agent tab';
  }
  if (first.startsWith('compare')) return 'Compare';
  return SCREENS[first] ?? first;
}

/** How many times each screen came up, most first. */
export function screens(rows: readonly UsageRow[]): [string, number][] {
  const n = new Map<string, number>();
  for (const r of rows) {
    if (r.type !== 'screen_view') continue;
    const s = screenOf(str(r, 'path'));
    n.set(s, (n.get(s) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]);
}

/** The last screen a person saw. */
export function lastScreen(rows: readonly UsageRow[]): string | null {
  let last: UsageRow | null = null;
  for (const r of rows) if (r.type === 'screen_view' && (!last || r.at >= last.at)) last = r;
  return last ? screenOf(str(last, 'path')) : null;
}

/** The first link a person came in by, if any. */
export function cameBy(rows: readonly UsageRow[]): string | null {
  const links = rows.filter((r) => r.type === 'link_open').sort((a, b) => a.at.localeCompare(b.at));
  const path = links[0] ? str(links[0], 'path') : '';
  return path ? path.replace(/^https?:\/\/(www\.)?percho\.co/, '') : null;
}

// ─── one person ────────────────────────────────────────────────────────────

export interface Person {
  /** An account's user id, or a phone's. */
  key: string;
  phones: string[];
  rows: UsageRow[];
  first: string;
  last: string;
  /** Eastern days with any use. */
  days: string[];
  minutes: number;
  /** Newest first. */
  visitList: Visit[];
  films: number;
  /** Films of which half or more ran. */
  half: number;
  interests: Interest[];
  steps: Set<Step>;
}

const NOTHING: Known = { joined: false, kept: false, asked: false };

export function peopleOf(
  rows: readonly PersonRow[],
  book: PlaceBook,
  known: (key: string, phones: readonly string[]) => Known & { saved?: readonly Place[] } = () =>
    NOTHING,
  /** Told from more rows than these, where the caller has them. */
  owner = ownerOf(rows),
): Person[] {
  const by = new Map<string, PersonRow[]>();
  for (const r of rows) {
    const key = owner(r);
    const mine = by.get(key);
    if (mine) mine.push(r);
    else by.set(key, [r]);
  }
  return [...by].map(([key, mine]) => {
    const phones = [...new Set(mine.map((r) => r.install_id))];
    const facts = known(key, phones);
    const all = visits(mine);
    const watched = mine.filter((r) => r.type === 'film_watch');
    return {
      key,
      phones,
      rows: mine,
      first: all[all.length - 1]?.start ?? '',
      last: all[0]?.end ?? '',
      days: [...new Set(mine.map((r) => dayKey(r.at)))].sort(),
      minutes: all.reduce((n, v) => n + v.minutes, 0),
      visitList: all,
      films: watched.length,
      half: watched.filter(
        (r) => num(r, 'durationMs') > 0 && num(r, 'playedMs') / num(r, 'durationMs') >= 0.5,
      ).length,
      interests: interests(mine, book, facts.saved),
      steps: stepsOf(mine, facts),
    };
  });
}

// ─── everyone together ─────────────────────────────────────────────────────

/** The places that held people, by how many: who went past the film in the feed, and who kept it. */
export interface PlaceHold {
  place: Place;
  people: number;
  half: number;
  opened: number;
  kept: number;
}

export function placesThatHeld(people: readonly Person[]): PlaceHold[] {
  const by = new Map<string, PlaceHold>();
  for (const p of people) {
    for (const i of p.interests) {
      const half = i.watched >= 0.5;
      const kept = i.saved || i.shared;
      if (!half && i.opened === 0 && !kept) continue;
      const row = by.get(i.place.key) ?? { place: i.place, people: 0, half: 0, opened: 0, kept: 0 };
      row.people += 1;
      if (half) row.half += 1;
      if (i.opened > 0) row.opened += 1;
      if (kept) row.kept += 1;
      by.set(i.place.key, row);
    }
  }
  return [...by.values()].sort(
    (a, b) =>
      b.people - a.people ||
      b.kept - a.kept ||
      b.opened - a.opened ||
      a.place.name.localeCompare(b.place.name),
  );
}

/** Counts of a word among people, most first. */
export function tallyOf(words: Iterable<string | null | undefined>): [string, number][] {
  const n = new Map<string, number>();
  for (const w of words) if (w) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// ─── messages ──────────────────────────────────────────────────────────────

export interface MessageAt {
  thread_id: string;
  /** `buyer` or `agent`. */
  sender: string;
  created_at: string;
}

/**
 * How long an agent took to write back, in hours, at the middle: from the
 * first message of a buyer's left waiting to the agent's next. Null with no
 * answer yet. Who wrote when, and never what.
 */
export function replyHours(messages: readonly MessageAt[]): number | null {
  const waits: number[] = [];
  const since = new Map<string, string>();
  for (const m of [...messages].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const from = since.get(m.thread_id);
    if (m.sender === 'buyer') {
      if (!from) since.set(m.thread_id, m.created_at);
    } else if (from) {
      waits.push((Date.parse(m.created_at) - Date.parse(from)) / 3_600_000);
      since.delete(m.thread_id);
    }
  }
  return median(waits);
}
