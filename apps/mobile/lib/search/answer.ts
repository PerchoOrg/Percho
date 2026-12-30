/**
 * What a typed search says when no filmed place is what was asked for
 * (phase1500). Owner, 2026-12-30, on `/demos/agent-first-screen-v1`: 「搜索如果
 * 没有完全对应的有没有别的设计别让他落空？并且给出new request和new spotlight的
 * 选项？」; 「做」 on v3 of it.
 *
 *   known    — a community (or a city) we have, with no film: it says so, on
 *              its own card, and the filmed places nearest it follow.
 *   several  — more than one community may be meant: each is a card.
 *   close    — nothing by that name: the filmed names closest to it.
 *   unknown  — nothing by that name and nothing close: the filmed places
 *              nearest where the map was.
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
			return `No video tour of ${unmet.place.name} yet · nearest with one`;
		case "several":
			return "Which one do you mean?";
		case "close":
			return `Closest names to “${words}”`;
		case "unknown":
			return `We don’t know “${words}” yet · tours near here`;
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
