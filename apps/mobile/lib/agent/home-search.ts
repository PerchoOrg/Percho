/**
 * Searching the homes an agent may send a client (phase1177; owner,
 * 2026-12-23, of a page that had the hearted communities' homes and an address
 * box: 「有没有别的办法搜比如加filtering 和 map等」, then 「其他听你的建议」 on
 * `/demos/client-chat-v3`).
 *
 * The conditions are Search's since phase1668 (owner, 2027-01-01: 「这个 Filtering
 * 感觉 … 和 Community 那边的 Filtering 应该大体上是一致的」, then 「做」 on
 * `/demos/share-homes-v1`), by the same rule (`@percho/shared/finder-homes`),
 * with one of its own: how lately a home was listed. The page had its own six
 * until then, its places the cities of lists already sent to that client.
 *
 * Since phase1678 the page has communities beside the homes, under the same box
 * and the same conditions; what is typed in the box names either (`eitherNamed`).
 *
 * Two answers of the server make it. The homes as they are sent and drawn come
 * from the agent's own routes, and are on the page at once; what Filters ask of
 * each comes from Search's own answer, with the listing's id to join the two by
 * (`homesAmong`). Asked of the database with the homes, those conditions made
 * the list twice as slow to come. Pure.
 */
import {
	type FinderFilters,
	NO_FILTERS,
	communityKey,
	groupsOn,
} from "@percho/shared/finder";
import type {
	LiveHome,
	LiveHomes,
	LivePlace,
} from "@percho/shared/finder-homes";
import { hasLink, looksLikeAddress } from "@percho/shared/lookup";
import type { ClientHome } from "@percho/shared/messages";
import { type Among, homesLeft } from "../search/among";
import { fold } from "../search/typed";
import {
	type NamedPlace,
	type WhereChip,
	type WherePlaces,
	type WhereRow,
	whereNamed,
} from "../search/where-places";

export type HomeFilters = FinderFilters & {
	/** Listed within this many days. */
	listedDays: number | null;
};

export const NO_HOME_FILTERS: HomeFilters = { ...NO_FILTERS, listedDays: null };

export const asksAnything = (f: HomeFilters): boolean =>
	f.listedDays !== null || groupsOn(f).length > 0;

const DAY_MS = 86_400_000;

/** What the sheets choose from here: the homes there are to send, by the community each is in. */
export interface HomesAmong extends Among {
	homes: LiveHomes;
	listedWithin: (days: number | null) => LiveHomes;
	/** The community a home is in, by the home's id. */
	placeOf: ReadonlyMap<string, NamedPlace>;
}

/** A home Search's answer does not have yet: it was read a few minutes before. */
const NOT_SAID: LiveHome = {
	price: 0,
	beds: 0,
	baths: 0,
	sqft: 0,
	acres: 0,
	built: 0,
	kind: "house",
	hoa: null,
	traits: 0,
	pending: false,
	high: null,
};

/**
 * The homes there are to send as Filters read them. Every one of them is in it:
 * one missing from `facts` by the figures it is drawn with, one in a community
 * missing from `communities` by that community's name and city. What is not
 * for sale any more, or is under contract, is in `facts` alone and left out.
 */
export function homesAmong(
	homes: readonly ClientHome[],
	facts: LiveHomes,
	communities: readonly NamedPlace[],
	now: number,
): HomesAmong {
	const said = new Map<string, { at: string; home: LiveHome }>();
	for (const [at, { homes: here }] of facts)
		for (const home of here) if (home.id) said.set(home.id, { at, home });
	const places = new Map(communities.map((c) => [c.id, c]));
	const byName = new Map(communities.map((c) => [`${c.name}|${c.city}`, c.id]));
	const bare = (id: string, h: ClientHome): NamedPlace => ({
		id,
		name: h.community ?? "",
		city: h.city ?? "",
		features: {
			id,
			kind: "community",
			tags: [],
			...(h.lat !== null && h.lng !== null
				? { point: { lat: h.lat, lng: h.lng } }
				: {}),
		},
	});

	const live = new Map<string, { has: LivePlace["has"]; homes: LiveHome[] }>();
	const placeOf = new Map<string, NamedPlace>();
	const listed = new Map<string, number>();
	for (const h of homes) {
		const fact = said.get(h.id);
		const name = `${h.community}|${h.city}`;
		const at = fact?.at ?? byName.get(name) ?? name;
		const place = places.get(at) ?? bare(at, h);
		places.set(at, place);
		placeOf.set(h.id, place);
		listed.set(h.id, Date.parse(h.listedAt));
		const here = live.get(at) ?? { has: facts.get(at)?.has ?? [], homes: [] };
		live.set(at, here);
		here.homes.push({
			...(fact?.home ?? NOT_SAID),
			id: h.id,
			// A home with no price answers no price asked.
			price: h.price ?? Number.NaN,
			beds: h.beds ?? 0,
			baths: h.baths ?? 0,
			sqft: h.sqft ?? 0,
			pending: false,
		});
	}

	const within = new Map<number, LiveHomes>();
	return {
		places: [...places.values()].filter((p) => live.has(p.id)),
		homes: live,
		placeOf,
		listedWithin: (days) => {
			if (days === null) return live;
			const known = within.get(days);
			if (known) return known;
			const since = now - days * DAY_MS;
			const recent = new Map(
				[...live].map(([id, p]) => [
					id,
					{
						has: p.has,
						homes: p.homes.filter(
							(h) => (listed.get(h.id ?? "") ?? 0) >= since,
						),
					},
				]),
			);
			within.set(days, recent);
			return recent;
		},
	};
}

/**
 * What passes, the hearted communities' homes apart from the rest; each as the
 * server ordered them. Null while something is asked and what it is asked of
 * is not in.
 */
export function searchHomes(
	homes: readonly ClientHome[],
	among: HomesAmong | null,
	filters: HomeFilters,
): { liked: ClientHome[]; more: ClientHome[] } | null {
	let passing = homes;
	if (asksAnything(filters)) {
		const left = among && homesLeft(among, filters);
		if (!left) return null;
		const ids = new Set(left.map((h) => h.id));
		passing = homes.filter((h) => ids.has(h.id));
	}
	return {
		liked: passing.filter((h) => h.liked),
		more: passing.filter((h) => !h.liked),
	};
}

const keyOf = (p: NamedPlace) => communityKey(p.name, p.id);

/** The communities the client put a heart on, the one with the most homes first. */
export function likedChips(
	homes: readonly ClientHome[],
	{ placeOf }: HomesAmong,
): WhereChip[] {
	const count = new Map<NamedPlace, number>();
	for (const h of homes) {
		const place = h.liked ? placeOf.get(h.id) : undefined;
		if (place) count.set(place, (count.get(place) ?? 0) + 1);
	}
	return [...count]
		.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
		.map(([p]) => ({ key: keyOf(p), label: p.name }));
}

// ─── Typed ───────────────────────────────────────────────────────────────────

const homesCount = (n: number) =>
	`${n.toLocaleString("en-US")} ${n === 1 ? "home" : "homes"}`;

/** A row of what the typed words name; `homes`, that it is the homes in a community. */
export type EitherRow = WhereRow & { homes?: true };

const NO_MORE: WherePlaces = { areas: [], cities: [] };

/**
 * What the typed words name where communities and homes are chosen on one page
 * (phase1678). A community with a tour is a row of its own, to be looked at and
 * picked, whichever of the two is up. With the homes up there is a second one
 * over it, "Homes in Windward", which narrows the page to them; a community
 * with no tour, which cannot be sent, has that one alone. A city, a school or a
 * part of Atlanta narrows, and says how many homes that is where homes are up.
 */
export function eitherNamed(
	typed: string,
	kind: "communities" | "homes",
	/** The communities with a tour, and the places named beside them. */
	toured: {
		places: readonly NamedPlace[];
		offers: WherePlaces;
		homes: LiveHomes | null;
	},
	/** The homes there are to send; null until they are in. */
	among: HomesAmong | null,
): EitherRow[] {
	const has = new Set(toured.places.map((p) => p.id));
	const others = among?.places.filter((p) => !has.has(p.id)) ?? [];
	const byId = new Map(among?.places.map((p) => [p.id, p]));
	const count = (key: string) =>
		(among && homesLeft(among, { ...NO_FILTERS, where: [key] })?.length) ?? 0;
	const homesIn = (row: WhereRow): EitherRow[] => {
		const place = byId.get(row.id);
		const key = place && keyOf(place);
		const n = key ? count(key) : 0;
		return key && n > 0
			? [
					{
						id: key,
						key,
						name: `Homes in ${row.name}`,
						sub: `${n.toLocaleString("en-US")} for sale`,
						homes: true,
					},
				]
			: [];
	};
	if (kind === "communities" || !among)
		return [
			...whereNamed(typed, toured.offers, toured.places, toured.homes),
			...whereNamed(typed, NO_MORE, others, null)
				.filter((row) => !row.key)
				.flatMap(homesIn),
		];
	return whereNamed(
		typed,
		NO_MORE,
		[...toured.places, ...others],
		among.homes,
	).flatMap((row): EitherRow[] => {
		if (!row.key) return [...homesIn(row), ...(has.has(row.id) ? [row] : [])];
		const n = count(row.key);
		// Every home here is in Georgia: a city says no state.
		const sub = row.sub.replace(/^City · .+/, "City");
		return n > 0 ? [{ ...row, sub: `${sub} · ${homesCount(n)}` }] : [];
	});
}

/** A home with what it is found by, folded once: there are four thousand. */
export interface NamedHome {
	home: ClientHome;
	address: string;
	/** With its city after it, as an address is pasted. */
	whole: string;
	mls: string;
}

export const namedHomes = (homes: readonly ClientHome[]): NamedHome[] =>
	homes.map((home) => ({
		home,
		address: fold(home.address ?? ""),
		whole: fold(`${home.address ?? ""} ${home.city ?? ""}`),
		mls: home.mls ?? "",
	}));

/** Most homes typed words bring back. */
const HOMES = 12;

/** "7712345", "FMLS #7712345", "#77123": an FMLS number, or the first five figures of one. */
const mlsTyped = (typed: string): string | null =>
	typed.match(/^\s*(?:f?mls)?\s*(?:number|no\.?)?\s*#?\s*(\d{5,})\s*$/i)?.[1] ??
	null;

/** The homes with that FMLS number, or whose address has the words at the start of a word. */
export function homesNamed(
	typed: string,
	homes: readonly NamedHome[],
): ClientHome[] {
	const number = mlsTyped(typed);
	const q = fold(typed);
	if (!q) return [];
	const first: ClientHome[] = [];
	const then: ClientHome[] = [];
	for (const h of homes) {
		if ((number && h.mls.startsWith(number)) || h.whole.startsWith(q))
			first.push(h.home);
		else if (` ${h.address}`.includes(` ${q}`)) then.push(h.home);
	}
	return [...first, ...then].slice(0, HOMES);
}

/** What is said when the words name no home and no place here, once a look-up has found none either. */
export function nothingNamed(typed: string): string {
	if (hasLink(typed))
		return "We couldn’t find a home for sale from that link. Try typing its address.";
	if (mlsTyped(typed)) return "No home for sale here has that FMLS number.";
	if (looksLikeAddress(typed))
		return "Percho has no home for sale at that address.";
	return "Nothing by that name yet.";
}

/** A community or a home sent as a link: its name or its address, and its page. */
export interface SentLink {
	what: "community" | "home";
	name: string | null;
	url: string | null;
}

/**
 * What goes by the share sheet for communities and homes sent as links
 * (phase1179): each one's name or address over its page on the site. Nothing of
 * a listing's figures: the page says them, with FMLS's terms.
 */
export function linksText(who: string, sent: readonly SentLink[]): string {
	const of = (what: SentLink["what"], many: string) => {
		const n = sent.filter((x) => x.what === what).length;
		return n === 0 ? [] : [n === 1 ? `a ${what}` : `${n} ${many}`];
	};
	const said = [...of("community", "communities"), ...of("home", "homes")];
	const lines = sent.map((x) => [x.name, x.url].filter(Boolean).join("\n"));
	return [`${who}, ${said.join(" and ")} I’d like you to see:`, ...lines].join(
		sent.length === 1 ? " " : "\n\n",
	);
}
