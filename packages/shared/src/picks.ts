/**
 * Community Picks (phase888, phase893) — what both apps must word alike: the
 * letter an agent's list opens with, drafted for them to change, and the
 * limits of a list.
 *
 * Owner, 2026-12-10, on `/demos/client-picks-v3`: the title and note should
 * read as the agent's own (「title 和note再想想更显得诚意一些」) — the client
 * named, "I", the agent's signature; the word is "community" throughout
 * (phase879). Pure.
 */

import { COMMUNITY_COMPARE_MAX } from "./community-compare";
import {
	KIND_WORDS,
	PRICE_BANDS,
	type FinderFilters,
	type PriceBand,
	commuteWords,
	budgetWords as rangeOf,
	whereLabel,
} from "./finder";
import { usdPrice } from "./money";

/**
 * At most this many places in a list an agent makes: as many as stand side by
 * side in Compare (phase1214; owner, 2026-12-23: 「把community picks的上线从10个
 * 降低到5个 和compare的上线保持一致」 — ten until then).
 */
export const PICKS_MAX = COMMUNITY_COMPARE_MAX;

/**
 * What a list may hold on the server: one made when the limit was ten, or by a
 * phone that has not taken the update, keeps its places. The app only lets
 * such a list grow shorter.
 */
export const PICKS_HELD_MAX = 10;

/** A "why I picked it" line, at most. */
export const PICKS_REASON_MAX = 200;

/** Why a client passed a place (phase1063): the page's few, and the words each is shown as. */
export const PASS_REASONS = ["far", "old", "price", "style", "other"] as const;
export type PassReason = (typeof PASS_REASONS)[number];
export const PASS_REASON_WORDS: Record<PassReason, string> = {
	far: "Too far",
	old: "Homes too old",
	price: "Over budget",
	style: "Not our style",
	other: "Something else",
};

/** Before a try that failed is made again, in ms. */
const TRY_AGAIN_AFTER = [1000, 3000];

/**
 * The way of a client's answers on one place to their agent (phase1586), on the
 * page and in the app: one at a time, tried again when it does not go through,
 * and given up for a newer one. Until then a heart that did not reach the
 * server stayed lit, and was gone when the list was next opened.
 *
 * Resolves to "failed" only for the newest answer: the caller puts back what
 * the server has, and says so.
 */
export function answerSender(waits: readonly number[] = TRY_AGAIN_AFTER) {
	let newest = 0;
	let before: Promise<unknown> = Promise.resolve();
	return (
		send: () => Promise<boolean>,
	): Promise<"sent" | "failed" | "replaced"> => {
		newest += 1;
		const mine = newest;
		const run = async () => {
			for (const wait of [0, ...waits]) {
				if (wait > 0) await new Promise((r) => setTimeout(r, wait));
				if (mine !== newest) return "replaced";
				if (await send()) return "sent";
			}
			return mine === newest ? "failed" : "replaced";
		};
		const done = before.then(run);
		before = done;
		return done;
	};
}

/**
 * How the letter greets them: "Marcus" for "Marcus Reed", "Lily & Tom" for
 * "Lily & Tom Chen" — a couple keeps both first names and drops the shared
 * last name.
 */
export function greetingName(clientName: string): string {
	const words = clientName.trim().split(/\s+/).filter(Boolean);
	const joined = words.findIndex((w) => w === "&" || w.toLowerCase() === "and");
	if (joined > 0) {
		// "Lily & Tom Chen" → "Lily & Tom"; "Lily & Tom" stays.
		return words.slice(0, Math.min(words.length, joined + 2)).join(" ");
	}
	return words[0] ?? clientName.trim();
}

/** "Lily & Tom, 4 communities I'd love to show you" */
export function letterTitle(
	clientName: string,
	communities: number,
	cities = 0,
): string {
	return `${greetingName(clientName)}, ${placesWords(communities, cities, "a")} I'd love to show you`;
}

/** A link for several people greets none by name: "4 communities I'd love to show you" (phase1636). */
export function linkTitle(communities: number, cities = 0): string {
	const places = placesWords(communities, cities, "a");
	return `${places.charAt(0).toUpperCase()}${places.slice(1)} I'd love to show you`;
}

/** One person on a link, and what they said of its places (phase1636). Null until they say their name. */
export type PersonSaid = {
	name: string | null;
	answers: readonly {
		placeId: string;
		answer: "like" | "maybe" | "pass" | null;
		/** Why a place was passed. */
		passReason: string | null;
		note: string | null;
	}[];
};

/** How many gave an answer, and those of them who have said their name. */
export type Gave = { count: number; names: string[] };

export type PlaceSaid = Record<"like" | "maybe" | "pass", Gave> & {
	notes: { name: string | null; reason: string | null; note: string | null }[];
};

/**
 * What everybody on a link said of one place, put together and still each
 * their own (owner, 2026-12-31: 「不要 override 可以去累计」, 「看到谁谁谁点赞…以及
 * 谁谁谁说了什么话」). Null when nobody has said anything of it.
 */
export function placeSaid(
	people: readonly PersonSaid[],
	placeId: string,
): PlaceSaid | null {
	const here = people.flatMap(({ name, answers }) => {
		const a = answers.find((x) => x.placeId === placeId);
		const reason = a?.answer === "pass" ? a.passReason : null;
		return a && (a.answer || a.note)
			? [{ name: name && greetingName(name), answer: a.answer, reason, note: a.note }]
			: [];
	});
	if (here.length === 0) return null;
	const gave = (answer: "like" | "maybe" | "pass"): Gave => {
		const who = here.filter((x) => x.answer === answer);
		return { count: who.length, names: who.flatMap((x) => x.name ?? []) };
	};
	return {
		like: gave("like"),
		maybe: gave("maybe"),
		pass: gave("pass"),
		notes: here
			.filter((x) => x.note || x.reason)
			.map(({ name, reason, note }) => ({ name, reason, note })),
	};
}

/**
 * The clients typed in one field (phase1636; owner, 2026-12-31: 「用逗号分开每个人，
 * 然后我们自动识别每个人的名字」): a comma, a semicolon or a line between two
 * people, in any script; "Lily & Tom Chen" stays the couple it is. Each once,
 * as first typed.
 */
export function clientNames(typed: string): string[] {
	const names = typed
		.split(/[,，、;；\n]+/)
		.map((n) => n.trim().replace(/\s+/g, " "))
		.filter(Boolean);
	return names.filter(
		(n, i) => names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i,
	);
}

/**
 * "3 communities", "a city", "2 cities", "4 places" when both (phase916) —
 * `one` is how a single one starts: "a" in a sentence, "1" in a count.
 */
export function placesWords(
	communities: number,
	cities: number,
	one: "a" | "1" = "1",
): string {
	const n = communities + cities;
	const noun =
		cities === 0
			? n === 1
				? "community"
				: "communities"
			: communities === 0
				? n === 1
					? "city"
					: "cities"
				: "places";
	return `${n === 1 ? one : n} ${noun}`;
}

/**
 * The note, drafted in the agent's voice and signed with their first name.
 * Without a client it is on a link for several people.
 *
 * It says nothing the agent has not done and promises nothing for them: most
 * write no line under each place (owner, 2026-12-31: 「agent不会一个一个都留言
 * 不要overcommit」).
 */
export function letterNote(clientName: string | null, agentName: string): string {
	const agentFirst = agentName.trim().split(/\s+/)[0] ?? agentName.trim();
	return [
		clientName === null ? "Hi," : `Hi ${greetingName(clientName)},`,
		"",
		"I picked these with you in mind. Watch the tours when you have a few minutes, tap ♥ on the ones you like, and we can talk about which to see in person.",
		"",
		`— ${agentFirst}`,
	].join("\n");
}

/** "$500K – $750K", "under $750K", "over $1.5M"; null when no band is chosen. */
export function budgetWords(price: readonly PriceBand[]): string | null {
	const bands = PRICE_BANDS.filter((b) => price.includes(b.value));
	const first = bands[0];
	const last = bands[bands.length - 1];
	if (!first || !last) return null;
	if (first.from === 0 && Number.isFinite(last.to)) return `under ${usdPrice(last.to)}`;
	if (!Number.isFinite(last.to)) return `over ${usdPrice(first.from)}`;
	return `${usdPrice(first.from)} – ${usdPrice(last.to)}`;
}

/**
 * What a list's homes cost, mid-sentence: its range since phase1127, or the
 * bands of a list made before; null when any price will do.
 */
export function listPriceWords(
	filters: Partial<Pick<FinderFilters, "price" | "budget">>,
): string | null {
	const range = rangeOf(filters.budget ?? null, "");
	return range
		? range.replace(/^Up/, "up")
		: budgetWords(filters.price ?? []);
}

/** The conditions a list is named by; the last two are absent from a list made before phase1127. */
export type NamedConditions = Pick<FinderFilters, "where" | "price" | "kinds"> &
	Partial<Pick<FinderFilters, "budget" | "commute">>;

/**
 * The conditions in a few words (phase904): "Suwanee, Johns Creek,
 * $500K – $750K, Houses", "North Atlanta, 45 min to Perimeter". Places past
 * three are counted.
 */
export function conditionsWords(filters: NamedConditions): string {
	const places = [...new Set(filters.where.map(whereLabel))];
	const where =
		places.length <= 3
			? places.join(", ")
			: `${places.slice(0, 2).join(", ")} +${places.length - 2}`;
	return [
		where,
		// A place of work with no most narrowed nothing.
		filters.commute?.max != null ? commuteWords(filters.commute) : null,
		listPriceWords(filters),
		filters.kinds.length > 0 ? filters.kinds.map((k) => KIND_WORDS[k]).join(" or ") : null,
	]
		.filter(Boolean)
		.join(", ");
}

/**
 * What new picks are called until the agent names them (phase904; owner:
 * 「默认名字叫 community picks for xxx（filtering conditions）」):
 * "Community picks for Lily & Tom (Suwanee, $500K – $750K)". Named for what
 * they hold (phase919; owner: 「只有city在picks里 起名就city 混合就both 只有
 * community 就community」): "City picks …", "City & community picks …".
 */
export function picksName(
	clients: readonly string[],
	filters: NamedConditions,
	places: { communities: number; cities: number } = { communities: 1, cities: 0 },
): string {
	const names = clients.map(greetingName);
	const who =
		names.length <= 1
			? (names[0] ?? "")
			: `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
	const conditions = conditionsWords(filters);
	const what =
		places.cities === 0
			? "Community picks"
			: places.communities === 0
				? "City picks"
				: "City & community picks";
	return [`${what}${who ? ` for ${who}` : ""}`, conditions ? `(${conditions})` : null]
		.filter(Boolean)
		.join(" ");
}
