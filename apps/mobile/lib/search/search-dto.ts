/**
 * Search result DTO (phase D) — mirrors `apps/web/lib/listings/search.ts`.
 * Parsed defensively so a field the server stops sending degrades to a
 * text-only row rather than a crash.
 */

export interface SearchListing {
	id: string;
	slug: string;
	address: string;
	city: string;
	state: string;
	zip?: string;
	price?: number;
	beds?: number;
	baths?: number;
	sqft?: number;
	coverUrl?: string;
	lat?: number;
	lng?: number;
	/** FMLS listing number, FMLS homes only (IDX rule 13.7.b). */
	mlsNumber?: string;
}

export interface SearchCommunity {
	id: string;
	slug: string;
	name: string;
	city: string;
	state: string;
	heroUrl?: string;
	lat?: number;
	lng?: number;
}

/** A city with a film (phase409); tapping it opens `/city/[slug]`. */
export interface SearchCity {
	slug: string;
	name: string;
	state: string;
	county?: string;
	posterUrl?: string;
	lat?: number;
	lng?: number;
	/** Its median price, from the list of them all (phase1602); not from a search. */
	price?: number;
}

/** A metro area (phase1554); tapping it opens its card, `/area/[slug]`. */
export type SearchArea = Omit<SearchCity, "county"> & {
	/** Its Census Bureau name, which names its main cities; as `price`. */
	also?: string;
};

/** A school (phase410); tapping it flies the map to it. */
export interface SearchSchool {
	id: string;
	name: string;
	level?: string;
	city?: string;
	zip?: string;
	lat: number;
	lng: number;
}

/** One community the words may have meant (phase625) — none has shown as a result. */
export interface SearchCandidate {
	id: string;
	name: string;
	city?: string;
	lat?: number;
	lng?: number;
	/** It has a card, of its film or of its photographs: its row opens it instead of requesting it. */
	slug?: string;
}

/** A city or a community the words named, with no film of it (phase1500). */
export interface NamedPlace {
	name: string;
	/** A community's; a city is asked for by its name. */
	communityId?: string;
	/** A community's city. */
	city?: string;
	state?: string;
	/** Absent from a server before phase1500, or where the table has none. */
	lat?: number;
	lng?: number;
}

export interface SearchResult {
	cities: SearchCity[];
	/** Empty from a server before phase1554. */
	areas: SearchArea[];
	schools: SearchSchool[];
	listings: SearchListing[];
	communities: SearchCommunity[];
	/**
	 * Only when no city and no community came back (phase508): whether the
	 * words named a city or a community we hold without a film. Absent when
	 * neither, or from an older server.
	 */
	placeKind?: "city" | "community";
	/** The city, or the one community, the words meant, when the server is sure (phase510). */
	place?: NamedPlace;
	/**
	 * The words name nothing we know: what came back is the filmed names closest
	 * to them (phase1500). Absent from an older server.
	 */
	close?: true;
	/**
	 * The communities the words may have meant, nearest name first (phase625):
	 * the requester says which. Empty for a city, and from an older server.
	 */
	candidates: SearchCandidate[];
}

const str = (v: unknown): string | undefined =>
	typeof v === "string" && v.length > 0 ? v : undefined;
const num = (v: unknown): number | undefined =>
	typeof v === "number" && Number.isFinite(v) ? v : undefined;

function parseListing(v: unknown): SearchListing | null {
	if (!v || typeof v !== "object") return null;
	const o = v as Record<string, unknown>;
	const id = str(o.id);
	const slug = str(o.slug);
	const address = str(o.address);
	const city = str(o.city);
	if (!id || !slug || !address || !city) return null;
	return {
		id,
		slug,
		address,
		city,
		state: str(o.state) ?? "GA",
		zip: str(o.zip),
		price: num(o.price),
		beds: num(o.beds),
		baths: num(o.baths),
		sqft: num(o.sqft),
		coverUrl: str(o.coverUrl),
		lat: num(o.lat),
		lng: num(o.lng),
		mlsNumber: str(o.mlsNumber),
	};
}

function parseCommunity(v: unknown): SearchCommunity | null {
	if (!v || typeof v !== "object") return null;
	const o = v as Record<string, unknown>;
	const id = str(o.id);
	const slug = str(o.slug);
	const name = str(o.name);
	const city = str(o.city);
	if (!id || !slug || !name || !city) return null;
	return {
		id,
		slug,
		name,
		city,
		state: str(o.state) ?? "GA",
		heroUrl: str(o.heroUrl),
		lat: num(o.lat),
		lng: num(o.lng),
	};
}

function parseCity(v: unknown): (SearchCity & SearchArea) | null {
	if (!v || typeof v !== "object") return null;
	const o = v as Record<string, unknown>;
	const slug = str(o.slug);
	const name = str(o.name);
	if (!slug || !name) return null;
	return {
		slug,
		name,
		state: str(o.state) ?? "GA",
		county: str(o.county),
		posterUrl: str(o.posterUrl),
		lat: num(o.lat),
		lng: num(o.lng),
		price: num(o.price),
		also: str(o.also),
	};
}

function parseSchool(v: unknown): SearchSchool | null {
	if (!v || typeof v !== "object") return null;
	const o = v as Record<string, unknown>;
	const id = str(o.id);
	const name = str(o.name);
	const lat = num(o.lat);
	const lng = num(o.lng);
	if (!id || !name || lat === undefined || lng === undefined) return null;
	return {
		id,
		name,
		level: str(o.level),
		city: str(o.city),
		zip: str(o.zip),
		lat,
		lng,
	};
}

function parseCandidate(v: unknown): SearchCandidate | null {
	if (!v || typeof v !== "object") return null;
	const o = v as Record<string, unknown>;
	const id = str(o.id);
	const name = str(o.name);
	if (!id || !name) return null;
	return {
		id,
		name,
		city: str(o.city),
		lat: num(o.lat),
		lng: num(o.lng),
		slug: str(o.slug),
	};
}

export function parseSearchResult(json: unknown): SearchResult {
	const o = (json ?? {}) as Record<string, unknown>;
	const listings = Array.isArray(o.listings) ? o.listings : [];
	const communities = Array.isArray(o.communities) ? o.communities : [];
	// A server from before phase409 sends no `cities`: an empty group, not a crash.
	const cities = Array.isArray(o.cities) ? o.cities : [];
	const areas = Array.isArray(o.areas) ? o.areas : [];
	const schools = Array.isArray(o.schools) ? o.schools : [];
	return {
		schools: schools
			.map(parseSchool)
			.filter((x): x is SearchSchool => x !== null),
		cities: cities.map(parseCity).filter((x): x is SearchCity => x !== null),
		areas: areas.map(parseCity).filter((x): x is SearchArea => x !== null),
		listings: listings
			.map(parseListing)
			.filter((x): x is SearchListing => x !== null),
		communities: communities
			.map(parseCommunity)
			.filter((x): x is SearchCommunity => x !== null),
		...placeOf(o.place),
		...(o.close === true ? { close: true as const } : {}),
		candidates: (Array.isArray(o.candidates) ? o.candidates : [])
			.map(parseCandidate)
			.filter((x): x is SearchCandidate => x !== null),
	};
}

function placeOf(v: unknown): Pick<SearchResult, "placeKind" | "place"> {
	if (!v || typeof v !== "object") return {};
	const o = v as Record<string, unknown>;
	const { kind } = o;
	if (kind !== "city" && kind !== "community") return {};
	const name = str(o.name);
	const communityId = str(o.communityId);
	// A community's name only when it is ONE community (it carries the id).
	if (!name || (kind === "community" && !communityId))
		return { placeKind: kind };
	return {
		placeKind: kind,
		place: {
			name,
			...(kind === "community" ? { communityId, city: str(o.city) } : {}),
			state: str(o.state),
			lat: num(o.lat),
			lng: num(o.lng),
		},
	};
}
