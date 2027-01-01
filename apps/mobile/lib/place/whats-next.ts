import { miles as milesBetween } from "@percho/shared/recommend";
/**
 * Where to go when a place has been seen to its end (phase1639): the cities
 * with communities the buyer has not seen, by how far they are from the one
 * just finished, how near in price to what the buyer has been looking at, and
 * whether they liked something there. And what the end is called: what was
 * finished, by its name and its count. Owner, 2026-12-31: 「永远不要说 "That's
 * all of them for now" … 看他看完什么，没看什么，根据这个来决定给他推荐下一个的
 * 区域」.
 *
 * PURE: the phone's own pool and its own record of what was seen and liked.
 */
import { ATLANTA_AREA } from "@percho/shared/regions";
import type { CommunityCardV3, FeedCardV3 } from "../feed/card-types";
import { inTurn } from "../feed/for-sale";
import type { FeedPool } from "../feed/generate-feed";
import type { GeoUnit } from "../feed/geo-unit";
import { NORTH_CITIES, isNorthern, northFirst } from "../feed/north";

/** What a deck comes to the end of. */
export type EndOf =
	| { kind: "city"; id: string }
	| { kind: "area"; id: string }
	| { kind: "community"; id: string; homes: number }
	| { kind: "found" | "saved" | "list"; count: number; ids: readonly string[] };

export interface NextPlace {
	card: FeedCardV3;
	name: string;
	/** Why this one: what they liked there, or its prices, and how far. */
	why: string;
	/** How much of it is left to see. */
	left: string;
	/** Both in one line, for a row. */
	short: string;
	/** What is dealt when it is chosen: its own card, then what is in it. */
	cards: readonly FeedCardV3[];
}

export interface Known {
	seen: ReadonlySet<string>;
	liked: ReadonlySet<string>;
	/** Cities already finished in this deck. */
	done: ReadonlySet<string>;
}

/** Fewer than this left to see is not a place to send anyone. */
const MIN_LEFT = 3;
/** A liked place there is worth this many miles; a price twice as far off costs about 17. */
const LIKED_MILES = 10;
const PRICE_MILES = 25;
const NEAR_IN_PRICE = 0.15;
/** Outside the same metro area, this far is as far as "next" goes. */
const REACH_MILES = 60;

export const cityCard = (unit: GeoUnit): FeedCardV3 => ({
	kind: "area",
	id: `area-${unit.id}`,
	unit,
});

/** Of each city, when several are dealt one after another. */
const OF_EACH = 2;

/**
 * A metro area's cities, the ones where the most homes are sold first, and the
 * first few of the north (`lib/feed/north.ts`).
 */
export function citiesOf(pool: FeedPool, area: GeoUnit): GeoUnit[] {
	return northFirst(
		pool.geoUnits
			.filter((u) => u.citySlug && area.citySlugs?.includes(u.citySlug))
			.sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0)),
		{ north: (u) => isNorthern(u.id), start: NORTH_CITIES },
	);
}

/** Cities in the order given, each with two of its communities behind it. */
export function mixed(
	pool: FeedPool,
	units: readonly GeoUnit[],
	seen: ReadonlySet<string>,
): FeedCardV3[] {
	return units.flatMap((u) => [
		cityCard(u),
		...inTurn(within(pool, u.id), seen).slice(0, OF_EACH),
	]);
}

const many = (n: number, one: string, more: string) =>
	`${n} ${n === 1 ? one : more}`;

/** "$619K" or "$1.6M" off a card's figures. */
function priceOf(card: {
	glance?: { cells?: readonly { value: string; label: string }[] } | undefined;
}): number | null {
	const cell = card.glance?.cells?.find((c) => c.label === "median price");
	const m = /^\$([\d.]+)([KM])$/.exec(cell?.value ?? "");
	return m ? Number(m[1]) * (m[2] === "M" ? 1_000_000 : 1_000) : null;
}

const mid = (ns: readonly number[]): number | null =>
	ns.length === 0
		? null
		: ([...ns].sort((a, b) => a - b)[Math.floor(ns.length / 2)] ?? null);

const within = (pool: FeedPool, cityId: string) =>
	pool.communities.filter((c) => c.geoUnitId === cityId);

/** The city the end is of: the one finished, or where most of a list is. */
function homeCity(pool: FeedPool, end: EndOf): GeoUnit | undefined {
	if (end.kind === "city") return pool.geoUnits.find((u) => u.id === end.id);
	if (end.kind === "community") {
		const at = pool.communities.find((c) => c.slug === end.id)?.geoUnitId;
		return pool.geoUnits.find((u) => u.id === at);
	}
	if (end.kind === "area") return undefined;
	const count = new Map<string, number>();
	for (const c of pool.communities) {
		if (c.geoUnitId && end.ids.includes(c.id))
			count.set(c.geoUnitId, (count.get(c.geoUnitId) ?? 0) + 1);
	}
	for (const u of pool.geoUnits) {
		if (end.ids.includes(`area-${u.id}`))
			count.set(u.id, (count.get(u.id) ?? 0) + 1);
	}
	const top = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
	return pool.geoUnits.find((u) => u.id === top);
}

/** "That’s all 36 communities in Suwanee": what was finished, never "for now". */
export function endLine(pool: FeedPool, end: EndOf): string {
	switch (end.kind) {
		case "city": {
			const name = pool.geoUnits.find((u) => u.id === end.id)?.name ?? "here";
			const n = within(pool, end.id).length;
			return n === 1
				? `That’s our one community in ${name}`
				: `That’s all ${n} communities in ${name}`;
		}
		case "area": {
			const area = pool.areas?.find((u) => u.areaSlug === end.id);
			const n = pool.geoUnits.filter((u) =>
				area?.citySlugs?.includes(u.citySlug ?? ""),
			).length;
			return `That’s all ${n} cities in ${area?.name ?? "here"}`;
		}
		case "community": {
			const name = pool.communities.find((c) => c.slug === end.id)?.name;
			return end.homes === 1
				? `That’s the one home for sale in ${name ?? "here"}`
				: `That’s all ${end.homes} homes for sale in ${name ?? "here"}`;
		}
		case "found":
			return `That’s all ${end.count} places you found`;
		case "saved":
			return `That’s all ${end.count} places you saved`;
		case "list":
			return `That’s all ${end.count} places here`;
	}
}

export function whatsNext(
	pool: FeedPool,
	end: EndOf,
	known: Known,
	n = 3,
): NextPlace[] {
	if (end.kind === "community") return nextCommunities(pool, end.id, known, n);
	const here = homeCity(pool, end);
	const ofList = end.kind !== "city" && end.kind !== "area" ? end.ids : [];
	const likedPrices = pool.communities.flatMap((c) =>
		known.liked.has(c.id) ? (priceOf(c) ?? []) : [],
	);
	const aim = mid(likedPrices) ?? (here ? priceOf(here) : null);
	const from =
		here?.centroid ??
		(end.kind === "area"
			? pool.areas?.find((u) => u.areaSlug === end.id)?.centroid
			: undefined);
	const areaOf = (unit: GeoUnit | undefined) =>
		pool.areas?.find((a) => a.citySlugs?.includes(unit?.citySlug ?? ""));
	const area =
		end.kind === "area"
			? pool.areas?.find((u) => u.areaSlug === end.id)
			: areaOf(here);
	const near = pool.geoUnits
		.flatMap((unit) => {
			if (!from || !unit.citySlug || known.done.has(unit.id)) return [];
			const sameArea = area !== undefined && areaOf(unit) === area;
			const miles = milesBetween(from, unit.centroid);
			if (!sameArea && miles > REACH_MILES) return [];
			const all = within(pool, unit.id);
			const left = all.filter((c) => !known.seen.has(c.id));
			if (left.length < MIN_LEFT) return [];
			const liked = all.filter((c) => known.liked.has(c.id));
			const inList = all.filter((c) => ofList.includes(c.id)).length;
			const price = priceOf(unit);
			const off = aim && price ? Math.abs(Math.log(price / aim)) : 0.5;
			const why = [
				inList > 0
					? end.kind === "saved"
						? `You saved ${inList} here`
						: `${inList} of these here`
					: liked[0]
						? `You liked ${liked[0].name} here`
						: off < NEAR_IN_PRICE
							? "Similar prices"
							: null,
				here && here.id !== unit.id
					? `${Math.max(1, Math.round(miles))} mi from ${here.name}`
					: null,
			]
				.filter(Boolean)
				.join(" · ");
			return [
				{
					cost:
						miles +
						PRICE_MILES * off -
						LIKED_MILES * Math.min(2, liked.length + inList),
					next: {
						card: cityCard(unit),
						name: unit.name,
						why,
						short: [
							why.includes("You ") || inList > 0
								? why.split(" · ")[0]
								: here
									? `${Math.max(1, Math.round(miles))} mi away`
									: null,
							many(left.length, "community", "communities"),
						]
							.filter(Boolean)
							.join(" · "),
						left:
							left.length === all.length
								? `${all.length} communities you haven’t seen`
								: `${left.length} of ${all.length} communities left to see`,
						cards: [cityCard(unit), ...inTurn(all, known.seen)],
					},
				},
			];
		})
		.sort((a, b) => a.cost - b.cost)
		.slice(0, n)
		.map((x) => x.next);
	if (near.length > 0) return near;
	// Nothing around here, or all of it seen: Greater Atlanta, where the
	// communities are.
	return (pool.areas ?? [])
		.filter((a) => a !== area && a.areaSlug === ATLANTA_AREA)
		.map((a) => {
			const cities = citiesOf(pool, a);
			return {
				card: cityCard(a),
				name: a.name,
				why: "",
				left: `${many(cities.length, "city", "cities")} · ${cities.reduce((t, u) => t + within(pool, u.id).length, 0)} communities`,
				short: many(cities.length, "city", "cities"),
				cards: [cityCard(a), ...mixed(pool, cities, known.seen)],
			};
		})
		.slice(0, n);
}

/** After a community's homes: the communities near it that have homes for sale. */
function nextCommunities(
	pool: FeedPool,
	slug: string,
	known: Known,
	n: number,
): NextPlace[] {
	const here = pool.communities.find((c) => c.slug === slug);
	if (here?.lat === undefined || here.lng === undefined) return [];
	const from = { lat: here.lat, lng: here.lng };
	const aim = priceOf(here);
	return pool.communities
		.flatMap((c: CommunityCardV3) => {
			const homes = c.homesForSale ?? 0;
			if (c.id === here.id || homes === 0) return [];
			if (c.lat === undefined || c.lng === undefined) return [];
			const miles = milesBetween(from, { lat: c.lat, lng: c.lng });
			const price = priceOf(c);
			const off = aim && price ? Math.abs(Math.log(price / aim)) : 0.5;
			return [
				{
					cost: miles + 8 * off + (known.seen.has(c.id) ? 3 : 0),
					next: {
						card: c,
						name: c.name,
						why: [
							known.liked.has(c.id)
								? "You liked it"
								: off < NEAR_IN_PRICE
									? "Similar prices"
									: null,
							`${miles.toFixed(1)} mi from ${here.name}`,
						]
							.filter(Boolean)
							.join(" · "),
						left: `${many(homes, "home", "homes")} for sale`,
						short: `${miles.toFixed(1)} mi away · ${many(homes, "home", "homes")} for sale`,
						cards: [c],
					},
				},
			];
		})
		.sort((a, b) => a.cost - b.cost)
		.slice(0, n)
		.map((x) => x.next);
}
