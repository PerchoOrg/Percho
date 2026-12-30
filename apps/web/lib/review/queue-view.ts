/**
 * How the review queue is asked for and cut into pages (phase1264). PURE —
 * the page's address in, the boards to draw out.
 *
 * Owner 2026-12-24: 「支持列表模式 我想能快速审核 不用点进去就能看到所有照片
 * 如果太长可以分页」, 「可以分都会区 city community等等」. Everything chosen is in
 * the address, so a queue narrowed to one city can be sent to a reviewer.
 */
import { isAreaUnit } from '@/lib/cities/area-research';
import { z } from 'zod';

/** `make`: every place there is to film (`production.ts`); the rest are boards by where they stand. */
export const QUEUE_KEYS = ['make', 'review', 'fixing', 'rendering', 'show', 'waiting'] as const;
export type QueueKey = (typeof QUEUE_KEYS)[number];

/**
 * What a film is of: a metro area, a city, a community — its board's kind
 * (phase1303: an area has its own tables and its boards their own kind). An
 * area's film is cut off air and put on show by hand, once its card's figures
 * are stored (phase1461; it was on no card before).
 */
export const LEVELS = ['area', 'city', 'community'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_WORDS: Record<Level, { one: string; many: string }> = {
  area: { one: 'Metro area', many: 'Metro areas' },
  city: { one: 'City', many: 'Cities' },
  community: { one: 'Community', many: 'Communities' },
};

/**
 * A board's level is its kind. `geoUnit` is a city row's: one left in `cities`
 * from before areas had their own table still reads as an area.
 */
export function levelOf(kind: Level, geoUnit: string | null = null): Level {
  if (kind !== 'city') return kind;
  return isAreaUnit(geoUnit) ? 'area' : 'city';
}

/** Boards a page in the list, where each shows every photo it has. */
export const LIST_PAGE = 10;

const queueParams = z.object({
  q: z.enum(QUEUE_KEYS).catch('review'),
  /** In `show` (phase1546): the films, or the basic cards of the places without one. */
  of: z.enum(['video', 'basic']).catch('video'),
  view: z.enum(['list', 'cards', 'activity']).catch('list'),
  level: z.enum(LEVELS).optional().catch(undefined),
  city: z.string().trim().min(1).max(80).optional().catch(undefined),
  name: z.string().trim().min(1).max(80).optional().catch(undefined),
  /** In `make`: the version of the research prompt. */
  v: z.coerce.number().int().min(1).max(999).optional().catch(undefined),
  /** In `make` (phase1309): where a place stands; the places, the pipeline or the versions; the place opened. */
  st: z.enum(['none', 'researched', 'board', 'show']).optional().catch(undefined),
  tab: z.enum(['list', 'pipeline', 'versions']).catch('list'),
  one: z.string().uuid().optional().catch(undefined),
  sort: z.enum(['new', 'old']).catch('new'),
  page: z.coerce.number().int().min(1).max(500).catch(1),
});
export type QueueParams = z.infer<typeof queueParams>;

export const readParams = (raw: Record<string, unknown>): QueueParams => queueParams.parse(raw);

/** The queue's address with something changed. Any change but the page starts at page one. */
export function queueHref(now: QueueParams, over: Partial<QueueParams> = {}): string {
  const next = { ...now, page: 1, ...over };
  const q = new URLSearchParams({ q: next.q });
  if (next.q === 'show' && next.of !== 'video') q.set('of', next.of);
  if (next.view !== 'list') q.set('view', next.view);
  if (next.level) q.set('level', next.level);
  if (next.city) q.set('city', next.city);
  if (next.name) q.set('name', next.name);
  if (next.v) q.set('v', String(next.v));
  if (next.st) q.set('st', next.st);
  if (next.tab !== 'list') q.set('tab', next.tab);
  if (next.one) q.set('one', next.one);
  if (next.sort !== 'new') q.set('sort', next.sort);
  if (next.page > 1) q.set('page', String(next.page));
  return `/review?${q}`;
}

interface Sortable {
  level?: Level;
  /** The city it is in; a city's film, its own name; an area, none. */
  city: string | null;
  name: string;
  /** When it reached the queue it is in. */
  since: string;
  heldBy?: string | null;
}

/** The boards asked for, in order; the ones someone else holds last, as they cannot be judged. */
export function narrow<T extends Sortable>(
  items: readonly T[],
  p: Pick<QueueParams, 'level' | 'city' | 'name' | 'sort'>,
): T[] {
  const typed = p.name?.toLowerCase();
  const turn = p.sort === 'old' ? 1 : -1;
  return items
    .filter(
      (i) =>
        (!p.level || i.level === p.level) &&
        (!p.city || i.city === p.city) &&
        (!typed || i.name.toLowerCase().includes(typed)),
    )
    .sort(
      (a, b) =>
        Number(Boolean(a.heldBy)) - Number(Boolean(b.heldBy)) ||
        turn * a.since.localeCompare(b.since),
    );
}

/** Each city among these boards and how many are in it, by name. */
export function citiesAmong(items: ReadonlyArray<Pick<Sortable, 'city'>>): [string, number][] {
  const n = new Map<string, number>();
  for (const i of items) if (i.city) n.set(i.city, (n.get(i.city) ?? 0) + 1);
  return [...n].sort((a, b) => a[0].localeCompare(b[0]));
}

/** One page of a list, and how many there are; a page past the end is the last. */
export function pageOf<T>(items: readonly T[], page: number, size = LIST_PAGE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const at = Math.min(page, pages);
  return { page: at, pages, items: items.slice((at - 1) * size, at * size) };
}

/** "Dec 24, 7:12 PM", in the console's Eastern time. */
const STAMP = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
export const stamp = (iso: string): string => STAMP.format(new Date(iso));

export function ago(iso: string, now: number): string {
  const m = Math.round((now - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}
