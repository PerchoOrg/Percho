/**
 * Picks for more than one person (phase1636; owner, 2026-12-31: 「用逗号分开每个人，
 * 然后我们自动识别每个人的名字，然后自动创建多个 clients」). They are on one link
 * together and see what the others said (later that day: 「发送的时候只有一个链接…
 * 他们之间也能看到互相的操作，它是一个累积的过程，所以不用在这层分开」). To keep two
 * apart, the agent sends twice. What is typed in step 1 as clients, and which
 * lists a draft still has to make. Pure.
 */
import { clientNames } from "@percho/shared/picks";

/**
 * A draft keeps what belongs to its link — for several people, or for anyone —
 * beside what belongs to each client, under no name.
 */
export const LINK = "";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The client already known by that name, as they are written. */
const knownAs = (name: string, known: readonly string[]) =>
	known.find((k) => same(k, name)) ?? name;

function withNames(
	chosen: readonly string[],
	names: readonly string[],
	known: readonly string[],
): string[] {
	const all = [...chosen];
	for (const n of names) {
		const name = knownAs(n, known);
		if (!all.some((c) => same(c, name))) all.push(name);
	}
	return all;
}

/**
 * What the box holds after a key or a paste: every name with a comma after it
 * is a client, and the rest stays to be typed on.
 */
export function typedClients(
	text: string,
	chosen: readonly string[],
	known: readonly string[],
): { clients: string[]; rest: string } {
	const last = Math.max(...[...",，、;；\n"].map((c) => text.lastIndexOf(c)));
	if (last < 0) return { clients: [...chosen], rest: text };
	return {
		clients: withNames(chosen, clientNames(text.slice(0, last)), known),
		rest: text.slice(last + 1).trimStart(),
	};
}

/**
 * Continue with a name still in the box: it is a client like the others, known
 * or new. Null when it is only the beginning of a client already known, who may
 * be the one meant: the agent taps which.
 */
export function clientsToGoOnWith(
	text: string,
	chosen: readonly string[],
	known: readonly string[],
): string[] | null {
	const names = clientNames(text);
	const unsure = names.some(
		(n) =>
			![...known, ...chosen].some((k) => same(k, n)) &&
			known.some((k) => k.toLowerCase().includes(n.toLowerCase())),
	);
	return unsure ? null : withNames(chosen, names, known);
}

/**
 * A first name typed for a client known by their whole one: "Lily", with Lily
 * Chen in the list. Said only where one client alone may be meant.
 */
export function meantClients(
	chosen: readonly string[],
	known: readonly string[],
): { typed: string; known: string }[] {
	return chosen.flatMap((typed) => {
		if (known.some((k) => same(k, typed))) return [];
		const like = known.filter((k) =>
			k.toLowerCase().startsWith(`${typed.toLowerCase()} `),
		);
		const [one] = like;
		return one && like.length === 1 && !chosen.includes(one)
			? [{ typed, known: one }]
			: [];
	});
}

type Made = {
	clients: readonly string[];
	/** The lists made, by client; the link's under `LINK`. */
	lists: Readonly<Record<string, string>>;
	sent: readonly string[];
	/** Whose share sheet closed without saying whether the link went. */
	unsure: readonly string[];
};

/** More than one person has a link for all of them beside their own lists; so has "anyone". */
export const hasLink = (d: Pick<Made, "clients">) => d.clients.length !== 1;

/**
 * Lists made for a draft that it is no longer for: of a client taken out, and
 * all of them when one client became several, or the other way, before anything
 * was sent. A list that was sent is its client's and stays, and so does one
 * that may have been (phase1645): its link would open on nothing.
 */
export function listsToDrop(d: Made): string[] {
	const names = Object.keys(d.lists);
	const out = [...d.sent, ...d.unsure];
	if (
		names.length > 0 &&
		LINK in d.lists !== hasLink(d) &&
		!names.some((n) => out.includes(n))
	)
		return names;
	return names.filter(
		(n) => n !== LINK && !d.clients.includes(n) && !out.includes(n),
	);
}

/**
 * Clients whose list was made for them alone, and may have been sent, in a
 * draft that is now for several (phase1645). That list stays theirs; the draft
 * lets go of it, and they get another under the link, where each taps their
 * own name: without one, theirs is not there to tap.
 */
export function listsToLeave(d: Made): string[] {
	if (!hasLink(d) || LINK in d.lists) return [];
	return d.clients.filter((c) => c in d.lists && d.unsure.includes(c));
}

/** "Lily and Daniel", "Lily, Daniel and Mei", "Lily, Daniel and 3 more". */
export function peopleWords(names: readonly string[]): string {
	if (names.length < 2) return names[0] ?? "";
	const shown = names.length > 3 ? names.slice(0, 2) : names.slice(0, -1);
	const rest =
		names.length > 3
			? `${names.length - 2} more`
			: (names[names.length - 1] ?? "");
	return `${shown.join(", ")} and ${rest}`;
}
