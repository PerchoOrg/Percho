/**
 * The Agent tab's one list (phase1151; owner 2026-12-22: 「clients - 用
 * messages 更好？ … you agent是干啥的 和message 可以合并吗」, then 「做」 on
 * `/demos/messages-tab-v6`): the agent's clients and the agent's own
 * conversations with other agents, together, whoever waits first. Pure.
 *
 * The order is the server's for clients (`clientOrder` in
 * `apps/web/lib/messages/rules.ts`), kept here because a mark made on the
 * phone — unread — moves a row too, and the agent's own rows join it.
 */
import type { Client } from "@percho/shared/messages";
import type { InboxRow } from "../messages/inbox";
import { byArchive, clientMark } from "../messages/marks";
import { lastLine, rowTime } from "../messages/thread";
import type { PickListItem } from "./api";
import { clientAt, clientLine, listsWithHomes } from "./clients";

export type AgentRow = {
	key: string;
	/** What the phone's marks know the row by. */
	mark: string;
	name: string;
	photoUrl: string | null;
	/** "9:41 AM", "Sat"; empty when the line is not dated. */
	time: string;
	line: string;
	/** When it last moved. */
	at: string;
	unread: boolean;
	/** The server has a message or a shortlist of theirs unread: reading it there is opening it. */
	unreadThere: boolean;
	/** New homes to send: the line is in green. */
	homes: boolean;
	/** Every list closed and no conversation: drawn faint. */
	closed: boolean;
	/** The agent's own agent, not a client: said beside the name. */
	theirs: boolean;
	/** What a tap opens. */
	open:
		| { to: "client"; key: string }
		| { to: "thread"; id: string }
		| { to: "picks"; code: string };
	/** How it is marked read where the server keeps that; null when it does not. */
	read: { client: string } | { thread: string } | null;
};

/** Waiting first: unread, then a message not answered, then homes to send. */
const rank = (r: AgentRow & { answered: boolean }) =>
	r.unread ? 0 : !r.answered ? 1 : r.homes ? 2 : 3;

export function agentInbox(
	clients: readonly Client[],
	picks: readonly PickListItem[],
	/** The agent's own rows, as a buyer's Messages tab would hold them. */
	theirs: readonly InboxRow[],
	/** Marks set unread by hand. */
	unread: Readonly<Record<string, true>>,
	now: Date,
): AgentRow[] {
	const rows: (AgentRow & { answered: boolean })[] = [];
	for (const c of clients) {
		const at = clientAt(c, picks);
		if (at === null) continue;
		const line = clientLine(c, picks, now);
		const mark = clientMark(c.key);
		const own = picks.filter((p) => c.pickIds.includes(p.id));
		rows.push({
			key: mark,
			mark,
			name: c.name,
			photoUrl: null,
			time: line.time,
			line: line.line,
			at,
			unread: c.unread || unread[mark] === true,
			unreadThere: c.unread,
			homes: listsWithHomes(own).length > 0,
			closed: line.closed,
			theirs: false,
			open: { to: "client", key: c.key },
			// With no account it is their shortlist that waits there (phase1646).
			read: c.threadId || c.unread ? { client: c.key } : null,
			answered: !(c.last && !c.last.mine),
		});
	}
	for (const r of theirs) {
		const t = r.thread;
		const first = r.picks[0];
		if (!t && !first) continue;
		rows.push({
			key: r.mark,
			mark: r.mark,
			name: r.name,
			photoUrl: r.photoUrl,
			time: rowTime(r.at, now),
			line: t
				? `${t.last.mine ? "You: " : ""}${lastLine(t.last)}`
				: (first?.title ?? ""),
			at: r.at,
			unread: t?.unread === true || unread[r.mark] === true,
			unreadThere: t?.unread === true,
			homes: false,
			closed: false,
			theirs: true,
			open: t
				? { to: "thread", id: t.id }
				: { to: "picks", code: first?.code ?? "" },
			read: t ? { thread: t.id } : null,
			answered: !(t && !t.last.mine),
		});
	}
	return rows
		.sort((a, b) => rank(a) - rank(b) || Date.parse(b.at) - Date.parse(a.at))
		.map(({ answered: _answered, ...row }) => row);
}

/**
 * What the agent's clients put on the Agent tab's count: each one with a
 * message not read, or marked unread by hand, and each new home to send that
 * was not there when the tab was last shown (phase1168; owner 2026-12-22:
 * 「agent tab一直显示数字6 点进去也不知道怎么消除」 — until then every home not
 * sent counted, looked at or not). The row still says "2 new homes to send".
 * A client archived or deleted counts for nothing until they are back in the
 * list.
 */
export function clientsWaiting(
	clients: readonly Client[],
	picks: readonly PickListItem[],
	marks: Parameters<typeof byArchive>[1] & {
		unread: Readonly<Record<string, true>>;
		seenHomes: readonly string[];
	},
): number {
	const seen = new Set(marks.seenHomes);
	const rows = clients.flatMap((c) => {
		const at = clientAt(c, picks);
		if (at === null) return [];
		const mark = clientMark(c.key);
		const homes = homesWaiting(picks.filter((p) => c.pickIds.includes(p.id)));
		return [
			{
				mark,
				at,
				count:
					(c.unread || marks.unread[mark] === true ? 1 : 0) +
					homes.filter((id) => !seen.has(id)).length,
			},
		];
	});
	return byArchive(rows, marks).shown.reduce((n, r) => n + r.count, 0);
}

/** The new homes to send across these lists, a home once for each list it is in. */
export const homesWaiting = (picks: readonly PickListItem[]): string[] =>
	listsWithHomes(picks).flatMap((p) => p.freshIds);
