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

import { KIND_WORDS, PRICE_BANDS, type FinderFilters, type PriceBand } from "./finder";

/** At most this many communities in one list (owner: 「一次最多可以选10个分享」). */
export const PICKS_MAX = 10;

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

/** The note, drafted in the agent's voice and signed with their first name. */
export function letterNote(clientName: string, agentName: string): string {
	const agentFirst = agentName.trim().split(/\s+/)[0] ?? agentName.trim();
	return [
		`Hi ${greetingName(clientName)},`,
		"",
		"I went through these myself with what you told me in mind, and left a line under each one on why I picked it. Watch the tours when you have ten minutes, tap ♥ on the ones you'd like to see in person, and I'll set up the visits.",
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
	if (first.from === 0 && Number.isFinite(last.to)) return `under ${money(last.to)}`;
	if (!Number.isFinite(last.to)) return `over ${money(first.from)}`;
	return `${money(first.from)} – ${money(last.to)}`;
}

function money(value: number): string {
	return value >= 1_000_000
		? `$${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`
		: `$${Math.round(value / 1000)}K`;
}

/**
 * The conditions in a few words (phase904): "Suwanee, Johns Creek,
 * $500K – $750K, Houses". Cities past three are counted.
 */
export function conditionsWords(
	filters: Pick<FinderFilters, "where" | "price" | "kinds">,
): string {
	const where =
		filters.where.length <= 3
			? filters.where.join(", ")
			: `${filters.where.slice(0, 2).join(", ")} +${filters.where.length - 2}`;
	return [
		where,
		budgetWords(filters.price),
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
	filters: Pick<FinderFilters, "where" | "price" | "kinds">,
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
