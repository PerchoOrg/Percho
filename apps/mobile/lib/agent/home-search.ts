/**
 * Searching the homes an agent may send a client (phase1177; owner,
 * 2026-12-23, of a page that had the hearted communities' homes and an address
 * box: 「有没有别的办法搜比如加filtering 和 map等」, then 「其他听你的建议」 on
 * `/demos/client-chat-v3`).
 *
 * The server hands over every home there is to send, each marked where this
 * client's lists and hearts are; the phone narrows them — by where, price,
 * rooms, size and how lately listed, and by the box's words — and lays them as
 * a list, the hearted communities' first, or on a map. Pure.
 */
import { budgetWords } from "@percho/shared/finder";
import type { ClientHome } from "@percho/shared/messages";

/** Among `where`: the communities the client put a heart on. Anything else there is a city's name. */
export const LIKED = "liked";

export type HomeFilters = {
	/** Empty: anywhere. */
	where: string[];
	budget: { min: number | null; max: number | null } | null;
	bedsMin: number | null;
	bathsMin: number | null;
	sqftMin: number | null;
	/** Listed within this many days. */
	listedDays: number | null;
};

export const NO_HOME_FILTERS: HomeFilters = {
	where: [],
	budget: null,
	bedsMin: null,
	bathsMin: null,
	sqftMin: null,
	listedDays: null,
};

/** What each row of the sheet offers; "Any" is null. */
export const BEDS = [2, 3, 4, 5] as const;
export const BATHS = [2, 3, 4] as const;
export const SIZES = [2000, 3000, 4000] as const;
export const LISTED = [7, 30] as const;

const DAY_MS = 86_400_000;

export function homeFits(h: ClientHome, f: HomeFilters, now: number): boolean {
	if (
		f.where.length > 0 &&
		!(f.where.includes(LIKED) && h.liked) &&
		!(h.city !== null && f.where.includes(h.city))
	)
		return false;
	const min = f.budget?.min ?? null;
	const max = f.budget?.max ?? null;
	if (min !== null || max !== null) {
		// A home with no price answers no price asked.
		if (h.price === null) return false;
		if (min !== null && h.price < min) return false;
		if (max !== null && h.price > max) return false;
	}
	if (f.bedsMin !== null && (h.beds ?? 0) < f.bedsMin) return false;
	if (f.bathsMin !== null && (h.baths ?? 0) < f.bathsMin) return false;
	if (f.sqftMin !== null && (h.sqft ?? 0) < f.sqftMin) return false;
	return (
		f.listedDays === null ||
		now - Date.parse(h.listedAt) <= f.listedDays * DAY_MS
	);
}

/** The box's words are all in its address, its community's name or its city's. */
export function homeNamed(h: ClientHome, query: string): boolean {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return true;
	const said = `${h.address ?? ""} ${h.community ?? ""} ${h.city ?? ""}`
		.toLowerCase()
		.replace(/[.,]/g, "");
	return words.every((w) => said.includes(w.replace(/[.,]/g, "")));
}

/** What passes, the hearted communities' homes apart from the rest; each as the server ordered them. */
export function searchHomes(
	homes: readonly ClientHome[],
	filters: HomeFilters,
	query: string,
	now: number,
): { liked: ClientHome[]; more: ClientHome[] } {
	const passing = homes.filter(
		(h) => homeFits(h, filters, now) && homeNamed(h, query),
	);
	return {
		liked: passing.filter((h) => h.liked),
		more: passing.filter((h) => !h.liked),
	};
}

/**
 * The places the sheet offers under Where: the hearted communities when there
 * are homes in any, then the cities of the client's lists, the ones with the
 * most homes first.
 */
export function whereOptions(homes: readonly ClientHome[], most = 6): string[] {
	const cities = new Map<string, number>();
	for (const h of homes) {
		if (h.picked && h.city) cities.set(h.city, (cities.get(h.city) ?? 0) + 1);
	}
	return [
		...(homes.some((h) => h.liked) ? [LIKED] : []),
		...[...cities]
			.sort((a, b) => b[1] - a[1])
			.slice(0, most)
			.map(([city]) => city),
	];
}

export type FilterChip = { key: string; label: string };

/** Each condition set, as the chip that says it and takes it off. */
export function filterChips(f: HomeFilters): FilterChip[] {
	return [
		...f.where.map((w) => ({
			key: `where:${w}`,
			label: w === LIKED ? "Where they liked" : w,
		})),
		...(f.budget && (f.budget.min !== null || f.budget.max !== null)
			? [{ key: "budget", label: budgetWords(f.budget, "") }]
			: []),
		...(f.bedsMin !== null
			? [{ key: "bedsMin", label: `${f.bedsMin}+ beds` }]
			: []),
		...(f.bathsMin !== null
			? [{ key: "bathsMin", label: `${f.bathsMin}+ baths` }]
			: []),
		...(f.sqftMin !== null
			? [
					{
						key: "sqftMin",
						label: `${f.sqftMin.toLocaleString("en-US")}+ sqft`,
					},
				]
			: []),
		...(f.listedDays !== null
			? [{ key: "listedDays", label: `Last ${f.listedDays} days` }]
			: []),
	];
}

/** The filters with one chip's condition taken off. */
export function withoutChip(f: HomeFilters, key: string): HomeFilters {
	if (key.startsWith("where:")) {
		return { ...f, where: f.where.filter((w) => `where:${w}` !== key) };
	}
	return key in NO_HOME_FILTERS ? { ...f, [key]: null } : f;
}

/**
 * What goes by the share sheet for homes sent as links (phase1179): each
 * home's address over its page on the site. Nothing of the listing's figures:
 * the page says them, with FMLS's terms.
 */
export function homesText(who: string, homes: readonly ClientHome[]): string {
	const lines = homes.map((h) => [h.address, h.url].filter(Boolean).join("\n"));
	return homes.length === 1
		? `${who}, a home I’d like you to see: ${lines[0] ?? ""}`
		: [`${who}, ${homes.length} homes I’d like you to see:`, ...lines].join(
				"\n\n",
			);
}

/**
 * Whether the box's words are to be looked up as an address, as Search looks
 * one up: they open with a house number and name no home among these.
 */
export const looksLikeAddress = (query: string, found: number): boolean =>
	found === 0 && /^\s*\d+\s+\S/.test(query);
