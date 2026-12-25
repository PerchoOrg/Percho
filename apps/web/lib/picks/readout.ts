/**
 * What one buyer did with their own page (phase1063.9) — the reading of
 * `community_pick_events` and the reaction rows that `/admin/people/pages` shows.
 * Pure: the page reads the rows.
 *
 * Every list an agent sends is read this way since phase1266 (owner
 * 2026-12-24: 「buyer pages 可以generalize 吗」); until then only the pages made
 * by hand for one buyer.
 *
 * Why: the pages are a trial of one question (owner, 2026-12-17) — does a
 * shortlist picked for a buyer change what they go to see, and do they come
 * back to it. So the reading is of acts, in the order they happened: opened,
 * on how many days, which tours and how far, what was answered and why, and
 * whether the shortlist was sent. With five buyers each one's own line of
 * events says more than any average.
 *
 * Since phase1071 an act names the browser it came from (`detail.browser`, a
 * random id the page keeps there; the app sends none) and a card come to rest
 * on the screen is an act of its own (`view`) — so one visitor's visits can be
 * told from another's, and a card passed over from one never scrolled to.
 */
import { PASS_REASONS, PASS_REASON_WORDS } from '@percho/shared/picks';

export interface ReadoutEvent {
  at: string;
  kind: string;
  placeId: string | null;
  detail: Record<string, unknown> | null;
}

export interface ReadoutReaction {
  placeId: string;
  verdict: string | null;
  passReason: string | null;
  note: string | null;
  /**
   * What the row itself keeps of the visit: when the tour was played, the
   * homes opened. All there is of a list read before acts were recorded
   * (2026-12-18), and no more than the acts say since.
   */
  watchedAt?: string | null;
  openedHomes?: readonly string[];
}

export interface ReadoutPlace {
  id: string;
  name: string;
}

export type Answer = 'like' | 'maybe' | 'pass';

export interface PlaceReadout extends ReadoutPlace {
  /** Its card came to rest on the screen, or something on it was tapped. */
  seen: boolean;
  /** The tour was started; and the furthest mark it reached, of 25 / 50 / 90. */
  played: boolean;
  watched: 0 | 25 | 50 | 90;
  /** Its list of homes was opened; and how many different homes were. */
  homesSeen: boolean;
  homes: number;
  answer: Answer | null;
  /** Why it was passed, in the page's words. */
  reason: string | null;
  note: string | null;
}

export interface Readout {
  opens: number;
  /** The days it was opened on, oldest first, as the reader's calendar has them: "Dec 18". */
  days: string[];
  /** Opened on a later day than the first. */
  cameBack: boolean;
  firstOpen: string | null;
  lastAct: string | null;
  played: number;
  /** Tours watched to the half or past it. */
  watchedHalf: number;
  mapOpened: boolean;
  liked: number;
  maybe: number;
  passed: number;
  notes: number;
  /** The last time the shortlist was sent; and whether an answer changed after it. */
  sentAt: string | null;
  changedSince: boolean;
  /**
   * Whether any visit told which cards came on screen. Those before phase1071
   * did not: of a page read only then, "not seen" cannot be said.
   */
  seenTold: boolean;
  /** The browsers its acts came from, in the order they first appeared. */
  browsers: string[];
  places: PlaceReadout[];
  timeline: { at: string; text: string; browser: string | null }[];
}

const answerOf = (value: unknown): Answer | null =>
  value === 'like' || value === 'maybe' || value === 'pass' ? value : null;

const reasonWords = (value: unknown): string | null => {
  const reason = PASS_REASONS.find((r) => r === value);
  return reason ? PASS_REASON_WORDS[reason] : null;
};

const MARKS = [25, 50, 90] as const;

const browserOf = (e: ReadoutEvent): string | null =>
  typeof e.detail?.browser === 'string' ? e.detail.browser : null;

/** One event as a line: "Watched half of Harvest Park". */
function line(e: ReadoutEvent, name: string): string {
  switch (e.kind) {
    case 'open':
      return 'Opened the page';
    case 'play':
      return `Played ${name}`;
    case 'watch': {
      const pct = e.detail?.pct;
      return pct === 90
        ? `Watched ${name} to the end`
        : pct === 50
          ? `Watched half of ${name}`
          : `Watched a quarter of ${name}`;
    }
    case 'map':
      return 'Opened the map';
    case 'view':
      return `Scrolled to ${name}`;
    case 'homes':
      return `Looked at the homes in ${name}`;
    case 'home':
      return `Opened a home in ${name}`;
    case 'verdict': {
      const why = reasonWords(e.detail?.reason);
      if (!e.detail || !('verdict' in e.detail)) {
        return why ? `Why not ${name}: ${why}` : `Took back the reason on ${name}`;
      }
      const answer = answerOf(e.detail.verdict);
      if (answer === 'like') return `Liked ${name}`;
      if (answer === 'maybe') return `Maybe on ${name}`;
      if (answer === 'pass') return why ? `Not for us: ${name} — ${why}` : `Not for us: ${name}`;
      return `Took back their answer on ${name}`;
    }
    case 'note':
      return `Wrote a note on ${name}`;
    case 'send':
      return 'Sent the shortlist';
    default:
      return e.kind;
  }
}

/**
 * `places` are the page's, in its order; `events` oldest first. `dayOf` names
 * the day of a moment on the reader's calendar, so the page decides the zone.
 */
export function readout(input: {
  places: readonly ReadoutPlace[];
  reactions: readonly ReadoutReaction[];
  events: readonly ReadoutEvent[];
  dayOf: (at: string) => string;
}): Readout {
  const nameOf = new Map(input.places.map((p) => [p.id, p.name]));
  const events = [...input.events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const opens = events.filter((e) => e.kind === 'open');
  const days = [...new Set(opens.map((e) => input.dayOf(e.at)))];
  const sends = events.filter((e) => e.kind === 'send');
  const sentAt = sends[sends.length - 1]?.at ?? null;

  const places = input.places.map((p): PlaceReadout => {
    const mine = events.filter((e) => e.placeId === p.id);
    const r = input.reactions.find((x) => x.placeId === p.id);
    const answer = answerOf(r?.verdict);
    const reached = mine.flatMap((e) =>
      e.kind === 'watch' ? MARKS.filter((m) => m === e.detail?.pct) : [],
    );
    return {
      ...p,
      seen: mine.length > 0,
      played: Boolean(r?.watchedAt) || mine.some((e) => e.kind === 'play' || e.kind === 'watch'),
      watched: reached.length > 0 ? (Math.max(...reached) as 25 | 50 | 90) : 0,
      homesSeen: mine.some((e) => e.kind === 'homes' || e.kind === 'home'),
      homes: new Set([
        ...(r?.openedHomes ?? []),
        ...mine.flatMap((e) => (e.kind === 'home' ? [String(e.detail?.home)] : [])),
      ]).size,
      answer,
      reason: answer === 'pass' ? reasonWords(r?.passReason) : null,
      note: r?.note || null,
    };
  });

  return {
    opens: opens.length,
    days,
    cameBack: days.length > 1,
    firstOpen: opens[0]?.at ?? null,
    lastAct: events[events.length - 1]?.at ?? null,
    played: places.filter((p) => p.played).length,
    watchedHalf: places.filter((p) => p.watched >= 50).length,
    mapOpened: events.some((e) => e.kind === 'map'),
    liked: places.filter((p) => p.answer === 'like').length,
    maybe: places.filter((p) => p.answer === 'maybe').length,
    passed: places.filter((p) => p.answer === 'pass').length,
    notes: places.filter((p) => p.note).length,
    sentAt,
    changedSince:
      sentAt !== null &&
      events.some(
        (e) => (e.kind === 'verdict' || e.kind === 'note') && Date.parse(e.at) > Date.parse(sentAt),
      ),
    seenTold: events.some((e) => e.kind === 'view'),
    browsers: [...new Set(events.flatMap((e) => browserOf(e) ?? []))],
    places,
    timeline: events.map((e) => ({
      at: e.at,
      text: line(e, (e.placeId && nameOf.get(e.placeId)) || 'a place no longer on the page'),
      browser: browserOf(e),
    })),
  };
}
