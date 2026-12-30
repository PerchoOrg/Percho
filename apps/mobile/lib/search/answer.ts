/**
 * What a typed search says when no filmed place is what was asked for
 * (phase1500). Owner, 2026-12-30, on `/demos/agent-first-screen-v1`: 「搜索如果
 * 没有完全对应的有没有别的设计别让他落空？并且给出new request和new spotlight的
 * 选项？」; 「做」 on v3 of it.
 *
 *   known    — a community (or a city) we have, with no film: it says so, on
 *              its own card.
 *   several  — more than one community may be meant: each is a card.
 *   close    — nothing by that name: the filmed names closest to it.
 *   unknown  — nothing by that name and nothing close.
 *
 * What was asked for is answered first, and plainly: there is none, and the
 * two ways on. The filmed communities nearby come last, as an aside (phase1506;
 * owner, 2026-12-30: 「要尊重事实，先告诉他没有一模一样的，他可以有两个 option，
 * 但是在最后可以给他一个 nearby 的 community」, 「不要把它作为主要的…应该作为一个
 * 辅助」), by 1, 2 and 3 miles.
 *
 * PURE.
 */
import { fuzzyNameDistance, mayMean } from "@percho/shared/fuzzy-name";
import { showRequestActions } from "./empty-actions";
import type { NamedPlace, SearchCandidate, SearchResult } from "./search-dto";
import { fold } from "./typed";

export type Unmet =
	| { kind: "known"; place: NamedPlace }
	| { kind: "several"; candidates: SearchCandidate[] }
	| { kind: "close" }
	| { kind: "unknown" };

/** Null when the search was met: a place came back, or schools or homes that the words were for. */
export function unmetOf(
	words: string,
	r: SearchResult,
	foundHere: number,
): Unmet | null {
	if (foundHere > 0) return null;
	if (r.close) return { kind: "close" };
	if (!showRequestActions(r)) return null;
	if (r.place) {
		return { kind: "known", place: r.place };
	}
	// Names that hold the words ("oak") are all meant. Where none does, the
	// server's are only like them, and one that shares no more than "Farms" is not.
	const candidates =
		r.placeKind === "community"
			? r.candidates
			: r.candidates.filter((c) => mayMean(fold(words), c.name));
	return candidates.length > 0
		? { kind: "several", candidates }
		: { kind: "unknown" };
}

/** The closest names first, whichever kind each is: "Windward" before the city of Winder for "windwrd". */
export function closestFirst<P>(
	words: string,
	places: readonly P[],
	nameOf: (p: P) => string,
): P[] {
	const off = (p: P) =>
		fuzzyNameDistance(fold(words), nameOf(p)) ?? Number.POSITIVE_INFINITY;
	return [...places].sort((a, b) => off(a) - off(b) || 0);
}

/** The line over the cards. */
export function pileTitle(
	unmet: Unmet | null,
	words: string,
	found: number,
): string {
	switch (unmet?.kind) {
		case "known":
			return `No video tour of ${unmet.place.name} yet`;
		case "several":
			return "Which one do you mean?";
		case "close":
			return `Closest names to “${words}”`;
		case "unknown":
			return `We don’t know “${words}” yet`;
		default:
			return `${found} for “${words}”`;
	}
}

export interface Point {
	lat: number;
	lng: number;
}

const EARTH_MI = 3959;
const RAD = Math.PI / 180;

/** Miles between two points, near enough for a metro area. */
export function milesBetween(a: Point, b: Point): number {
	const x = (b.lng - a.lng) * RAD * Math.cos(((a.lat + b.lat) / 2) * RAD);
	return Math.hypot(x, (b.lat - a.lat) * RAD) * EARTH_MI;
}

/** "1.6 mi away", "14 mi away". */
export function awayWords(miles: number): string {
	return `${miles < 9.95 ? Math.max(0.1, miles).toFixed(1) : Math.round(miles)} mi away`;
}

/** The `n` places nearest a point, nearest first, each with how far it is. */
export function nearestByMiles<P extends { lat?: number; lng?: number }>(
	places: readonly P[],
	from: Point,
	n: number,
): { place: P; miles: number }[] {
	return places
		.flatMap((place) => {
			const at = pointOf(place);
			return at ? [{ place, miles: milesBetween(from, at) }] : [];
		})
		.sort((a, b) => a.miles - b.miles)
		.slice(0, n);
}

/** How far "nearby" reaches, a mile at a time. */
const NEARBY_MI = [1, 2, 3];
const NEARBY_ROWS = 8;
/** Listed where there is none that near. */
const FARTHER_ROWS = 3;

/** The filmed places near a point, nearest first, under the mile each is
 *  within: those within three miles, or where there are none, the few nearest. */
export function nearbyByMile<P extends { lat?: number; lng?: number }>(
	places: readonly P[],
	from: Point,
): { place: P; miles: number; under: string }[] {
	const all = nearestByMiles(places, from, NEARBY_ROWS);
	const near = all.flatMap((n) => {
		const mi = NEARBY_MI.find((m) => n.miles <= m);
		return mi
			? [{ ...n, under: `Within ${mi} mile${mi === 1 ? "" : "s"}` }]
			: [];
	});
	return near.length > 0
		? near
		: all
				.slice(0, FARTHER_ROWS)
				.map((n) => ({ ...n, under: "None within 3 miles. The nearest:" }));
}

/** A row's point, when it has both halves of one. */
export function pointOf(p: { lat?: number; lng?: number }): Point | null {
	return p.lat !== undefined && p.lng !== undefined
		? { lat: p.lat, lng: p.lng }
		: null;
}

/** What the map is moved to hold: those within a metro area of the first. */
const TOGETHER_MI = 60;

export function heldTogether(points: readonly Point[]): Point[] {
	const [first] = points;
	return first
		? points.filter((p) => milesBetween(first, p) <= TOGETHER_MI)
		: [];
}
