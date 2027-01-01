/**
 * Whose list a link opens (phase1636), pure; the reads and writes are
 * `./people.ts`. Owner, 2026-12-31: 「每个人他的选项选择应该是单独的…不能混在一起，
 * 不能 override」, and 「每个人可以自己打开之后 去 claim 自己的名字」. What each said is
 * shown to everybody on the link, under their name (`everyoneOn`).
 *
 * A person is known by their account, or by the browser they came with. A link
 * made for one client is theirs who answers first; anybody after them says who
 * they are. A link made for several asks each for their name, and a link for
 * anyone asks nobody: each has their own list from their first answer.
 */
import { nameKey } from '@/lib/messages/rules';

/** Who is at the other end: an account, the browser, or (an app from before) neither. */
export type Who = {
  userId?: string | null | undefined;
  /** Every id this person has gone by: this browser's, and the one a link was handed on with. */
  browsers: readonly string[];
};

/** A list, as far as whose it is. */
export type Owned = {
  id: string;
  client_name: string;
  self_made: boolean;
  unnamed: boolean;
  browser: string | null;
  more_browsers: readonly string[];
  /** The account it belongs to: the list's own, or its conversation's. */
  holder: string | null;
};

export type Standing<L extends Owned> =
  /** This list is theirs. */
  | { kind: 'mine'; list: L }
  /** Nobody's yet: the first answer, or the first account, makes it theirs. */
  | { kind: 'free'; list: L }
  /** They get a list of their own at their first answer, with no question asked. */
  | { kind: 'new' }
  /** They say who they are before they answer. */
  | { kind: 'ask' };

const openedBy = (l: Owned, who: Who): boolean =>
  who.browsers.some((b) => b === l.browser || l.more_browsers.includes(b));

/** Somebody has this list: an account, or a browser that answered on it. */
export const isTaken = (l: Owned): boolean => l.browser !== null || l.holder !== null;

/**
 * @param link the list the link names, and whether it is for several
 * @param under the lists made or opened from it
 */
export function standingOf<L extends Owned>(
  link: L & { shared: boolean },
  under: readonly L[],
  who: Who,
): Standing<L> {
  const lists: readonly L[] = link.shared ? under : [link, ...under];
  const held = who.userId ? lists.find((l) => l.holder === who.userId) : undefined;
  if (held) return { kind: 'mine', list: held };
  // A list another account holds is not this account's, whatever browser opened it.
  const opened = lists.find((l) => openedBy(l, who) && (!who.userId || l.holder === null));
  if (opened) return { kind: 'mine', list: opened };
  if (link.shared) return under.some((l) => !l.self_made) ? { kind: 'ask' } : { kind: 'new' };
  if (!isTaken(link)) return { kind: 'free', list: link };
  // An app from before names neither its account nor itself: the link's own list, as it was.
  if (!who.userId && who.browsers.length === 0) return { kind: 'mine', list: link };
  return { kind: 'ask' };
}

/** A name to tap, and whether somebody already has: the same person on another device, or not. */
export type NameToClaim = { id: string; name: string; taken: 'no' | 'browser' | 'account' };

/** The names a link offers: the agent's own clients, in the order they were typed. */
export function namesOf<L extends Owned>(
  link: L & { shared: boolean },
  under: readonly L[],
): NameToClaim[] {
  const lists = link.shared ? under.filter((l) => !l.self_made) : [link];
  return lists
    .filter((l) => !l.unnamed)
    .map((l) => ({
      id: l.id,
      name: l.client_name,
      taken: l.holder ? 'account' : l.browser ? 'browser' : 'no',
    }));
}

/** A typed name that is one on the link nobody has taken: that one, not a second of it. */
export const sameFreeName = (names: readonly NameToClaim[], typed: string): string | null =>
  names.find((n) => n.taken === 'no' && nameKey(n.name) === nameKey(typed))?.id ?? null;

/** What a list is called until its person says their name. */
export const NO_NAME = 'Someone with the link';
/** What the agent sees of a link for anybody. */
export const ANYONE = 'Anyone with the link';

/** "Lily", "Lily and Daniel", "Lily, Daniel and Mei", "Lily, Daniel and 3 more". */
export function namesWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3)
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}
