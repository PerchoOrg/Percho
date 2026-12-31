/**
 * The finder's result when the server has answered (phase780).
 *
 * `/api/mobile/finder` says which communities pass the conditions, from what
 * the database holds; the phone draws those of them it has cards for, in its
 * own order (the buyer's score). Until the server answers, and whenever it
 * cannot be reached, the phone's own reading of the same rules stands — so
 * Search works offline as it did.
 *
 * PURE: no react / expo imports.
 */
import {
	type FinderFilters,
	type FinderKind,
	type FinderPlace,
	findPlaces,
} from "@percho/shared/finder";

/** The ids the server found, or null for a body that is not its answer. */
export function parseFinderAnswer(body: unknown): ReadonlySet<string> | null {
	if (typeof body !== "object" || body === null) return null;
	const found = (body as { found?: unknown }).found;
	if (!Array.isArray(found)) return null;
	return new Set(found.filter((id): id is string => typeof id === "string"));
}

/**
 * The places that pass: the server's answer when there is one, else the phone's
 * own. The server answers of communities; a city or a metro area itself is read
 * here always (phase1602).
 */
export function foundAmong<P extends FinderPlace>(
	places: readonly P[],
	filters: FinderFilters,
	kind: FinderKind,
	answered: ReadonlySet<string> | null,
): P[] {
	if (!answered) return findPlaces(places, filters, kind);
	return [
		...findPlaces(
			places.filter((p) => p.level),
			filters,
			kind,
		),
		...places.filter((p) => !p.level && answered.has(p.id)),
	];
}
