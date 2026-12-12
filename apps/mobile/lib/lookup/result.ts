/**
 * What the lookup's answer screen draws (phase977), worked out apart from
 * the screen so it can be tested. Owner off `/demos/address-lookup-v2`: a
 * filmed community shows its own card; one without a film, or a home in no
 * community, 「用附近的替代 然后给request/spotlight选项和搜不到一致」. PURE.
 */
import type { PickTile } from "../agent/api";
import { type PlaceLines, homeLines } from "../place/lines";
import type { LookupResult } from "./api";

export type LookupView =
	/** No house found at those words. */
	| { kind: "missing" }
	/** In a filmed community: its card. */
	| { kind: "filmed"; card: PickTile }
	/**
	 * In a community without a film (`name` set), or in none: the places to
	 * stand in, the first drawn large, then the request.
	 */
	| {
			kind: "standIn";
			name: string | null;
			lead: PickTile | null;
			rest: (PickTile & { miles?: number })[];
	  };

export function lookupView(r: LookupResult): LookupView {
	if (!r.address) return { kind: "missing" };
	if (r.community?.filmed && r.card) return { kind: "filmed", card: r.card };
	// In a community: the nearest filmed ones stand in. In none: the city's
	// film leads, then the nearest two.
	const places: (PickTile & { miles?: number })[] = r.community
		? r.nearby
		: [...(r.city ? [r.city] : []), ...r.nearby.slice(0, 2)];
	const [lead = null, ...rest] = places;
	return { kind: "standIn", name: r.community?.name ?? null, lead, rest };
}

/**
 * The headline: under the address, "is in Medlock Bridge"; under the house's
 * own photographs (phase981), "It’s in Medlock Bridge".
 */
export function isInWords(r: LookupResult): string {
	if (r.forSale)
		return r.community
			? `It’s in ${r.community.name}`
			: "It isn’t in a community we know";
	return r.community
		? `is in ${r.community.name}`
		: "isn’t in a community we know";
}

/** A stand-in place as a row: "1.2 mi away · Johns Creek, GA", then its figures. */
export function tileLines(t: PickTile & { miles?: number }): PlaceLines {
	const away = t.miles !== undefined ? `${t.miles} mi away` : null;
	return {
		name: t.name,
		where: [away, t.kind === "city" ? "City" : null, t.place]
			.filter(Boolean)
			.join(" · "),
		...(t.price ? { price: t.price } : {}),
		figures: t.facts,
	};
}

/** The message that goes with a place sent to a client, for the agent to change. */
export function sendMessage(r: LookupResult, place: PickTile): string {
	const isIt = r.community?.id === place.id;
	if (isIt)
		return `That one is in ${place.name}. Here’s the neighborhood, and what else is for sale there.`;
	if (place.kind === "city")
		return `That one is in ${place.name}. Here’s a look at the city.`;
	return r.community
		? `That one is in ${r.community.name}. Here’s ${place.name} nearby, which has a tour.`
		: `Here’s ${place.name}, close to that one, with a tour.`;
}

/**
 * The Search tab's address row (phase981): the house when it is for sale —
 * its price and rooms — else the address; where it is, and its community.
 */
export function lookupRowLines(r: LookupResult): PlaceLines {
	const where = (place: string) =>
		r.community ? `In ${r.community.name} · ${place}` : place;
	const h = r.forSale;
	if (h) {
		const lines = homeLines({
			address: h.address,
			city: h.place,
			...(h.price ? { price: h.price } : {}),
			...(h.beds ? { beds: h.beds } : {}),
			...(h.baths ? { baths: h.baths } : {}),
			...(h.sqft ? { sqft: h.sqft } : {}),
		});
		return { ...lines, where: where(h.place) };
	}
	return {
		name: r.address?.line ?? r.q,
		where: where(r.address?.place ?? ""),
		figures: [],
	};
}

/** The row's picture: the house's first photograph, else its community's. */
export function lookupImage(r: LookupResult): string | undefined {
	return r.forSale?.photos[0] ?? r.card?.cover ?? undefined;
}
