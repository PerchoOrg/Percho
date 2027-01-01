/**
 * The letter a client's picks open with, drafted in the client's language
 * (phase1135). The agent sees it as the client will and may change any of it;
 * what they have changed is theirs, and a change of language leaves it alone.
 * Pure.
 */
import type { Lang } from "@percho/shared/lang";
import { tx } from "@percho/shared/lang-tx";
import { letterNote, letterTitle, linkTitle } from "@percho/shared/picks";

export type Letter = { title: string; note: string };

/** Without a client it is a link's, for several people (phase1636): it greets none by name. */
export function draftLetter(
	client: string | null,
	agentName: string,
	places: { communities: number; cities: number },
	lang: Lang,
): Letter {
	return {
		title: tx(
			client === null
				? linkTitle(places.communities, places.cities)
				: letterTitle(client, places.communities, places.cities),
			lang,
		),
		note: letterNote(client, agentName)
			.split("\n")
			.map((line) => tx(line, lang))
			.join("\n"),
	};
}

/** Places may have come or gone since it was drafted: "4 communities" and "5" are one draft. */
const shape = (text: string) => text.trim().replace(/\d+/g, "#");

/** The letter for a new language: each half drafted again unless the agent wrote in it. */
export function relettered(
	letter: Letter,
	from: Lang,
	to: Lang,
	draft: (lang: Lang) => Letter,
): Letter {
	const was = draft(from);
	const now = draft(to);
	return {
		title: shape(letter.title) === shape(was.title) ? now.title : letter.title,
		note: shape(letter.note) === shape(was.note) ? now.note : letter.note,
	};
}

/** What a client was last sent picks in; English for someone new. */
export function langOfClient(
	lists: readonly { clientName: string; createdAt: string; lang?: Lang }[],
	client: string,
): Lang {
	let last: (typeof lists)[number] | undefined;
	for (const p of lists) {
		if (p.clientName !== client) continue;
		if (!last || last.createdAt < p.createdAt) last = p;
	}
	return last?.lang ?? "en";
}
