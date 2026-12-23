/**
 * A buyer's Messages tab as rows (phase1148; owner 2026-12-22: 「方案a比较好」
 * off `/demos/messages-tab-v1`): one row an agent — the conversation with
 * them and the Community Picks they sent, together — and the agents a buyer
 * can find to write to (phase1151). Pure.
 */
import type { BuyerThread, FoundAgent } from "@percho/shared/messages";
import type { BuyerPick } from "../you/agent-picks";
import { agentMark, byArchive } from "./marks";

export type InboxRow = {
	key: string;
	/** What the phone's marks know the row by (`./marks.ts`). */
	mark: string;
	name: string;
	photoUrl: string | null;
	thread: BuyerThread | null;
	/** The lists they sent, the newest first. */
	picks: BuyerPick[];
	/** When the row last moved: a message, or a list sent. */
	at: string;
};

const later = (a: string, b: string) =>
	Date.parse(a) >= Date.parse(b) ? a : b;

/** The rows, whichever moved last first. */
export function inboxRows(
	threads: readonly BuyerThread[],
	picks: readonly BuyerPick[],
): InboxRow[] {
	const rows = new Map<string, InboxRow>();
	for (const t of threads) {
		rows.set(t.agent.id, {
			key: t.agent.id,
			mark: agentMark(t.agent.id),
			name: t.agent.name,
			photoUrl: t.agent.photoUrl,
			thread: t,
			picks: [],
			at: t.last.at,
		});
	}
	for (const p of picks) {
		// A list an older server sent names its agent without an id: it goes
		// with the conversation of that name, else on a row of its own.
		const key =
			p.agent.id ??
			threads.find((t) => t.agent.name === p.agent.name)?.agent.id ??
			`name:${p.agent.name}`;
		const row = rows.get(key);
		if (row) {
			row.picks.push(p);
			row.at = later(row.at, p.sentAt);
		} else {
			rows.set(key, {
				key,
				mark: agentMark(key),
				name: p.agent.name,
				photoUrl: p.agent.photoUrl,
				thread: null,
				picks: [p],
				at: p.sentAt,
			});
		}
	}
	return [...rows.values()]
		.map((r) => ({
			...r,
			picks: r.picks.sort(
				(a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt),
			),
		}))
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/**
 * How many of these rows wait to be read, by the server's word or marked by
 * hand: the count on the tab. An archived or a deleted one does not count
 * until it is back in the list (phase1168).
 */
export function unreadRows(
	rows: readonly InboxRow[],
	marks: Parameters<typeof byArchive>[1] & {
		unread: Readonly<Record<string, true>>;
	},
): number {
	return byArchive(rows, marks).shown.filter(
		(r) => r.thread?.unread === true || marks.unread[r.mark] === true,
	).length;
}

/** An agent as the finder lists them, and the community the buyer's words named. */
export type FinderRow = {
	agent: FoundAgent;
	/** The community of theirs the search matched by its name; none when the agent's own name did, or nothing was typed. */
	about: FoundAgent["communities"][number] | null;
};

const has = (text: string, q: string) => text.toLowerCase().includes(q);

/**
 * The agents a buyer can write to (phase1151), those of a community the buyer
 * liked first, and — once something is typed — only the ones it names, by
 * their own name or a community's.
 */
export function findAgents(
	agents: readonly FoundAgent[],
	query: string,
	likedIds: readonly string[],
): FinderRow[] {
	const q = query.trim().toLowerCase();
	const liked = new Set(likedIds);
	const rows = agents.flatMap((agent): FinderRow[] => {
		if (!q) return [{ agent, about: null }];
		if (has(agent.name, q)) return [{ agent, about: null }];
		const about = agent.communities.find((c) => has(c.name, q));
		return about ? [{ agent, about }] : [];
	});
	const rank = (r: FinderRow) =>
		r.agent.communities.some((c) => liked.has(c.id)) ? 0 : 1;
	// A stable sort: the server's order holds within each half.
	return rows
		.map((r, i) => ({ r, i }))
		.sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
		.map(({ r }) => r);
}

/** "Canterbury Reserve", "Canterbury Reserve · 4 more": the communities under an agent's name. */
export function communitiesLine(row: FinderRow): string {
	const all = row.agent.communities;
	const first = row.about ?? all[0];
	if (!first) return "";
	return all.length > 1 ? `${first.name} · ${all.length - 1} more` : first.name;
}
