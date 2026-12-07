/**
 * The searches a buyer has made, newest first (phase744; owner, 2026-12-07:
 * 「you can look up不需要那个了 并且要记住历史搜索记录」). Shown under the box
 * when it has the keyboard and nothing typed — where the "You can look up"
 * examples stood.
 *
 * A search is remembered when it led somewhere: a result was opened, or the
 * keyboard's Search was pressed. Not on every pause in typing — "wind",
 * "windw" and "windward" are one search.
 *
 * Pure: the store hands over the list.
 */

/** As many as fit under the box without scrolling. */
export const HISTORY_MAX = 6;
/** Shorter than this the server does not search (`MIN_QUERY_LEN`). */
const MIN_LEN = 2;

/** `list` with `query` at its head, said once however it was capitalised. */
export function withSearch(list: readonly string[], query: string): string[] {
	const q = query.trim().replace(/\s+/g, " ");
	if (q.length < MIN_LEN) return [...list];
	const fold = (s: string) => s.toLowerCase();
	return [q, ...list.filter((x) => fold(x) !== fold(q))].slice(0, HISTORY_MAX);
}
