/**
 * Archived and unread, as the phone keeps them for a row of messages
 * (phase1151; owner 2026-12-22: 「每一个message 能不能左右滑动可以archive 之类
 * 的？」, then 「做」 on `/demos/messages-tab-v6`). Pure; the marks themselves
 * are `state/inbox-marks.ts`.
 *
 * A row is archived at a moment. Anything that moves it after that — a new
 * message, a new list — is later than the mark, so the row is back among the
 * others by itself and nothing has to un-archive it.
 */

/** A buyer's row with an agent, and an agent's own row with another agent. */
export const agentMark = (rowKey: string) => `a:${rowKey}`;
/** An agent's row for a client. */
export const clientMark = (clientKey: string) => `c:${clientKey}`;

/** Whether a row archived at `archivedAt` is still out of the list: nothing moved it since. */
export const isArchived = (
	archivedAt: string | undefined,
	movedAt: string,
): boolean =>
	archivedAt !== undefined && Date.parse(archivedAt) >= Date.parse(movedAt);

/** The rows in the list, and the ones behind "Archived". */
export function byArchive<R extends { mark: string; at: string }>(
	rows: readonly R[],
	archived: Readonly<Record<string, string>>,
): { shown: R[]; archived: R[] } {
	const out = { shown: [] as R[], archived: [] as R[] };
	for (const r of rows)
		(isArchived(archived[r.mark], r.at) ? out.archived : out.shown).push(r);
	return out;
}
