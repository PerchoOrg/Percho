/**
 * A buyer's Messages tab as rows (phase1148; owner 2026-12-22: 「方案a比较好」
 * off `/demos/messages-tab-v1`): one row an agent — the conversation with
 * them and the Community Picks they sent, together — and, while there is
 * none, the agents whose films the buyer liked. Pure.
 */
import type { BuyerThread } from "@percho/shared/messages";
import type { AskAgent } from "../../state/ask";
import type { CommunityCardV3 } from "../feed/card-types";
import type { BuyerPick } from "../you/agent-picks";

export type InboxRow = {
	key: string;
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

/** An agent a buyer can write to from the empty tab, and what about. */
export type LikedAgent = {
	agent: AskAgent;
	/** The liked communities their film is of, the latest like first. */
	places: CommunityCardV3[];
};

/**
 * The agents whose Spotlight is the film of a community the buyer liked, in
 * the order of the likes. A film of Percho's own credits no agent.
 */
export function likedAgents(
	communities: readonly CommunityCardV3[],
	likedIds: readonly string[],
): LikedAgent[] {
	const byId = new Map(communities.map((c) => [c.id, c]));
	const agents = new Map<string, LikedAgent>();
	for (const id of likedIds) {
		const card = byId.get(id);
		const by = card?.spotlightBy;
		if (!card || !by?.agentId) continue;
		const known = agents.get(by.agentId);
		if (known) known.places.push(card);
		else
			agents.set(by.agentId, {
				agent: { ...by, agentId: by.agentId },
				places: [card],
			});
	}
	return [...agents.values()];
}
