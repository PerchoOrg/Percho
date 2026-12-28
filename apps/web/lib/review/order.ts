/**
 * The order of a board's photographs as a reviewer puts them (phase1392; owner
 * 2026-12-28: 「应该允许拖拉照片人工调整顺序 尤其是选择第一张」). PURE — the page moves
 * them, `/api/review/boards/<id>` takes the order with the board's answer.
 *
 * A photograph is always under a line. One that is moved goes under the line
 * of the photograph it is dropped beside; the only photograph of a line takes
 * its line along, so no line is ever left with nothing on screen.
 *
 * A city's and a metro area's too since phase1410 (owner 2026-12-28: 「City的
 * review也可以分组 … 可以去更改照片的顺序」). Their lines carry number cards: a
 * card stays with the words that say it, on whichever photograph is there now.
 */
import type { BoardGroup, ShotGroup } from './board-view';

/** A line of the board, by its place among the board's lines before anything moved, with its photographs. */
export interface OrderLine {
  line: number;
  photos: string[];
}
export type Order = readonly OrderLine[];

/** Beside which photograph one is dropped, and on which side of it. */
export interface DropAt {
  photo: string;
  side: 'before' | 'after';
}

interface Shown {
  shots: ReadonlyArray<{ photoId: string }>;
  groups: readonly BoardGroup[];
}

/** The most photographs a line of a city's or a metro area's film is written over (`filmLine`, `lib/zod/city-profile.ts`). */
export const CITY_LINE_MAX = 4;
/** How many photographs a line of this board may be put over. */
export const lineMax = (board: { kind: string }): number =>
  board.kind === 'community' ? Number.POSITIVE_INFINITY : CITY_LINE_MAX;

/** The board as it came. */
export const orderOf = (board: Shown): Order =>
  board.groups.map((g, line) => ({
    line,
    photos: board.shots.slice(g.from - 1, g.to).map((s) => s.photoId),
  }));

export const sameOrder = (a: Order, b: Order): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The order with one photograph moved. The same order where nothing would change, or its new line has `most` already. */
export function movePhoto(
  order: Order,
  photo: string,
  to: DropAt,
  most = Number.POSITIVE_INFINITY,
): Order {
  const from = order.find((l) => l.photos.includes(photo));
  const into = order.find((l) => l.photos.includes(to.photo));
  if (!from || !into || photo === to.photo) return order;
  if (from !== into && from.photos.length === 1) {
    // Its line goes with it, to the nearer end of the line it is dropped on.
    const rest = order.filter((l) => l !== from);
    const at = into.photos.indexOf(to.photo) + (to.side === 'after' ? 1 : 0);
    const next = rest.indexOf(into) + (at * 2 > into.photos.length ? 1 : 0);
    return [...rest.slice(0, next), from, ...rest.slice(next)];
  }
  if (from !== into && into.photos.length >= most) return order;
  return order.map((l) => {
    const photos = l.photos.filter((p) => p !== photo);
    if (l !== into) return l === from ? { ...l, photos } : l;
    const at = photos.indexOf(to.photo) + (to.side === 'after' ? 1 : 0);
    return { ...l, photos: [...photos.slice(0, at), photo, ...photos.slice(at)] };
  });
}

/** The order with this photograph the film's first. */
export function putFirst(order: Order, photo: string, most?: number): Order {
  const first = order[0]?.photos[0];
  return first ? movePhoto(order, photo, { photo: first, side: 'before' }, most) : order;
}

/**
 * A line's number cards over the `n` photographs it has now: a card is up while
 * its figure is said, so each keeps its place in the line's time and never the
 * photograph it came on. One a photograph, in their order; those there is no
 * photograph for are `left`, the last ones.
 */
export function cardsOver<C>(
  cards: ReadonlyArray<C | null>,
  n: number,
): { on: Array<C | null>; left: C[] } {
  if (cards.length === n) return { on: [...cards], left: [] };
  const held = cards.flatMap((card, i) => (card === null ? [] : [{ card, i }]));
  const kept = held.slice(0, n);
  const on: Array<C | null> = Array.from({ length: n }, () => null);
  let next = 0;
  kept.forEach(({ card, i }, k) => {
    const then = Math.floor((i / cards.length) * n);
    // Room is kept for the cards that follow.
    const at = Math.min(Math.max(then, next), n - (kept.length - k));
    on[at] = card;
    next = at + 1;
  });
  return { on, left: held.slice(n).map((h) => h.card) };
}

/**
 * The board's shots and lines in this order: numbered anew, each with the
 * number it came with (`was`). A line's number cards are where they would be
 * drawn, `left` those that no photograph is left for; of a city's film each
 * photograph is in the part its line is told in.
 */
export function arranged<
  S extends { n: number; photoId: string; card?: string | null; group?: ShotGroup | null },
>(
  board: { shots: readonly S[]; groups: readonly BoardGroup[] },
  order: Order,
): { shots: Array<S & { was: number }>; groups: BoardGroup[]; left: string[] } {
  const byPhoto = new Map(board.shots.map((s) => [s.photoId, s]));
  const shots: Array<S & { was: number }> = [];
  const left: string[] = [];
  const groups = order.map((l) => {
    const line = board.groups[l.line] ?? { say: null, from: 1, to: 0 };
    const from = shots.length + 1;
    const own = l.photos.flatMap((photo) => byPhoto.get(photo) ?? []);
    const cards = cardsOver(
      board.shots.slice(line.from - 1, line.to).map((s) => s.card ?? null),
      own.length,
    );
    left.push(...cards.left);
    own.forEach((s, i) => {
      shots.push({
        ...s,
        ...(s.card === undefined ? {} : { card: cards.on[i] ?? null }),
        ...(line.part ? { group: line.part } : {}),
        was: s.n,
        n: shots.length + 1,
      });
    });
    return { ...line, from, to: shots.length };
  });
  return { shots, groups, left };
}

/** The photographs in runs of one group, as they stand: the first number of each run, its group and how many. */
export function runsOf<K extends string>(
  shots: ReadonlyArray<{ n: number; group: K | null }>,
): Map<number, { group: K; count: number }> {
  const out = new Map<number, { group: K; count: number }>();
  let open: { group: K; count: number } | null = null;
  for (const s of shots) {
    if (s.group && open?.group === s.group) open.count += 1;
    else {
      open = s.group ? { group: s.group, count: 1 } : null;
      if (open) out.set(s.n, open);
    }
  }
  return out;
}

/** Whether an order is of this board: each of its lines once, each of its photographs once. */
export function isOrderOf(order: Order, board: Shown): boolean {
  const came = orderOf(board);
  const photos = came.flatMap((l) => l.photos);
  const sorted = (xs: readonly (string | number)[]) => [...xs].sort().join();
  return (
    new Set(photos).size === photos.length &&
    order.every((l) => l.photos.length > 0) &&
    sorted(order.map((l) => l.line)) === sorted(came.map((l) => l.line)) &&
    sorted(order.flatMap((l) => l.photos)) === sorted(photos)
  );
}

/** Whether a board's photographs may be moved: while it still shows its film's plan. */
export const movable = (board: Shown & { stale: boolean }): boolean =>
  !board.stale && isOrderOf(orderOf(board), board);

/** An order is kept for a board as it came: one that has since changed on the server has none. */
export const orderKey = (board: Shown & { id: string }): string =>
  `${board.id} ${board.shots.map((s) => s.photoId.slice(0, 4)).join('')}`;

/** Orders kept in the browser between visits, by `orderKey`: written, and read back past anything malformed. */
export const packOrders = (all: ReadonlyMap<string, Order>): string => JSON.stringify([...all]);

export function unpackOrders(text: string | null): Map<string, Order> {
  const out = new Map<string, Order>();
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? '[]');
  } catch {
    return out;
  }
  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    const [id, order] = Array.isArray(entry) ? entry : [];
    const whole =
      Array.isArray(order) &&
      order.every(
        (l) =>
          typeof l?.line === 'number' &&
          Array.isArray(l.photos) &&
          l.photos.every((p: unknown) => typeof p === 'string'),
      );
    if (typeof id === 'string' && whole) out.set(id, order as Order);
  }
  return out;
}
