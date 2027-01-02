/**
 * What a client's row says on the agent's screens (phase1137): what waits for
 * the agent first, else the latest of theirs. Pure.
 *
 *   Emily      9:41 AM   Can you show me around in person?  · Canterbury Reserve
 *   Grace                3 new homes to send · her covers with their answers
 *   Daniel     Sat       You: Yes, see you at 2.
 *   Sarah      Thu       Watched 3 of 4 · 1 note
 */
import type { Client, ClientPage, ThreadMark } from "@percho/shared/messages";
import { lastLine, rowTime } from "../messages/thread";
import type { PickListItem } from "./api";

export type ClientLine = {
	/** Empty when nothing is dated: new homes list on days of their own. */
	time: string;
	line: string;
	/** The community their message was sent from. */
	about: string | null;
	/** The covers of the list the line is about. */
	marks: ThreadMark[];
	/** New homes to send: in green. */
	homes: boolean;
	/** Every list of theirs is closed, and there is no conversation. */
	closed: boolean;
};

/** A list's covers with the client's answers; a maybe comes from their own page. */
export const marksOf = (pick: PickListItem): ThreadMark[] =>
	(pick.marks ?? []).map((m) => ({
		id: m.id,
		cover: m.cover,
		answer: m.answer ?? m.verdict,
	}));

/**
 * Under a client's name on their own page (phase1662): that their account
 * joined by the agent's link, and what it calls itself where that is not what
 * the agent does. Null with no account, or when they wrote first.
 */
export function joinedLine(
	name: string,
	joined: ClientPage["joined"],
): string | null {
	if (!joined) return null;
	const own = joined.name?.trim();
	return own && own.toLowerCase() !== name.trim().toLowerCase()
		? `${own} in the app · joined from your link`
		: "Joined from your link";
}

/** "3 new homes to send" */
export const homesToSend = (n: number) =>
	`${n} new ${n === 1 ? "home" : "homes"} to send`;

/** The client's lists that are open and have new homes to send. */
export const listsWithHomes = (lists: readonly PickListItem[]) =>
	lists.filter((p) => !p.closed && p.newHomes > 0);

/**
 * The first of these lists with new homes not in `looked`, and those homes:
 * what the bar over the message field offers to review (phase1671).
 */
export function homesToReview(
	lists: readonly PickListItem[],
	looked: ReadonlySet<string>,
): { id: string; homes: string[] } | null {
	for (const p of listsWithHomes(lists)) {
		const homes = p.freshIds.filter((h) => !looked.has(h));
		if (homes.length > 0) return { id: p.id, homes };
	}
	return null;
}

/** The list a client without an account is sent the link of: the latest open one. */
export const linkToShare = (lists: readonly PickListItem[]) =>
	lists
		.filter((p) => !p.closed)
		.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ??
	null;

/** The app's own address, counted as an invitation's. */
const APP_LINK = "https://www.percho.co/app?s=invite";

/**
 * What an agent sends, by the share sheet, to a client they have written to
 * who has no account (phase1172): their list's link, whose page says there is
 * a message and where the app is (phase1173), and which opened in the app
 * makes the conversation theirs. A client with no open list is sent to the
 * app itself. Never what was written.
 */
export function inviteText(name: string, listUrl: string | null): string {
	return listUrl
		? `${name}, I sent you a message on Percho. Open your picks to get the app and read it: ${listUrl}`
		: `${name}, I sent you a message on Percho. Get the app to read it and reply: ${APP_LINK}`;
}

/** When a list last moved: its shortlist sent, else opened, else made. */
const movedAt = (p: PickListItem) =>
	[p.openedAt, p.answeredAt].reduce<string>(
		(latest, t) => (t && Date.parse(t) > Date.parse(latest) ? t : latest),
		p.createdAt,
	);

/**
 * When a client last moved (phase1151): their last message, or a list made
 * for them or opened by them, or their opening the agent's own link
 * (phase1636), whichever is later. Null for a client with none of them, which
 * the server does not send.
 */
export function clientAt(
	client: Client,
	picks: readonly PickListItem[],
): string | null {
	const times = [
		...(client.last ? [client.last.at] : []),
		...(client.joinedAt ? [client.joinedAt] : []),
		...picks.filter((p) => client.pickIds.includes(p.id)).map(movedAt),
	];
	return times.reduce<string | null>(
		(latest, t) =>
			latest === null || Date.parse(t) > Date.parse(latest) ? t : latest,
		null,
	);
}

export function clientLine(
	client: Client,
	picks: readonly PickListItem[],
	now: Date,
): ClientLine {
	const { last } = client;
	const own = picks
		.filter((p) => client.pickIds.includes(p.id))
		.sort((a, b) => Date.parse(movedAt(b)) - Date.parse(movedAt(a)));
	const base = {
		time: "",
		about: null,
		marks: [],
		homes: false,
		closed: !last && own.length > 0 && own.every((p) => p.closed),
	};
	if (last && !last.mine) {
		return {
			...base,
			time: rowTime(last.at, now),
			line: lastLine(last),
			about: last.community,
		};
	}
	const fresh = listsWithHomes(own);
	if (fresh[0]) {
		return {
			...base,
			line: homesToSend(fresh.reduce((n, p) => n + p.newHomes, 0)),
			marks: marksOf(fresh[0]),
			homes: true,
		};
	}
	const list = own.find((p) => !p.closed && !p.draft) ?? own[0];
	if (last && !(list && Date.parse(movedAt(list)) > Date.parse(last.at))) {
		return {
			...base,
			time: rowTime(last.at, now),
			line: `You: ${lastLine(last)}`,
		};
	}
	if (!list)
		return client.joinedAt
			? {
					...base,
					time: rowTime(client.joinedAt, now),
					line: "Joined from your link",
				}
			: { ...base, line: "" };
	return {
		...base,
		time: rowTime(movedAt(list), now),
		line: listLine(list),
		marks: marksOf(list),
	};
}

/** Where a list stands: "Sent, not opened yet", "Watched 3 of 4 · 1 note", "Sent a shortlist". */
function listLine(p: PickListItem): string {
	if (p.closed) return "Closed";
	if (p.draft) return "Draft, not sent yet";
	if (!p.openedAt && !p.answeredAt) return "Sent, not opened yet";
	return [
		p.answeredAt
			? "Sent a shortlist"
			: p.watched > 0
				? `Watched ${p.watched} of ${p.communities + (p.cities ?? 0)}`
				: "Opened",
		p.notes > 0 ? `${p.notes} ${p.notes === 1 ? "note" : "notes"}` : null,
	]
		.filter(Boolean)
		.join(" · ");
}

const called = (clients: readonly Client[], name: string) =>
	clients.filter(
		(c) => c.name.trim().toLowerCase() === name.trim().toLowerCase(),
	);

/** Two people of one name: the agent says which, from that client's page. */
const onlyThread = (clients: readonly Client[]): string | null => {
	const talking = clients.filter((c) => c.threadId !== null);
	return talking.length === 1 ? (talking[0]?.threadId ?? null) : null;
};

/**
 * The conversation of the client of this name, when they have one. Never that
 * of somebody who gave themselves the name on a link (phase1645): anybody may
 * write a client's name there, and what the agent sends their client is not
 * for them.
 */
export const threadOf = (
	clients: readonly Client[],
	name: string,
): string | null =>
	onlyThread(called(clients, name).filter((c) => !c.selfNamed));

/**
 * The conversation of the client whose row the agent taps: somebody who named
 * themselves too, where nobody the agent named is called the same.
 */
export const threadOfRow = (
	clients: readonly Client[],
	name: string,
): string | null => {
	const same = called(clients, name);
	return same.every((c) => c.selfNamed)
		? onlyThread(same)
		: threadOf(clients, name);
};
