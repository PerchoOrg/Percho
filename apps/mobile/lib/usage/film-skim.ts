/**
 * What was done to a film while it was in front, beside watching it
 * (phase1685): pictures turned by a tap, the bar touched, a hold that stopped
 * it. The card and the feed count here by the card's id, and the count goes
 * out with that stretch's `film_watch` (`useFilmWatch`): one event says how
 * long a film ran, how far it got and how it was gone through.
 *
 * Owner, 2027-01-01, on whether anyone uses the bar: nothing recorded it.
 */

export interface FilmSkim {
	/** Taps that turned to the next picture. */
	turns: number;
	/** Taps that turned to the one before. */
	backs: number;
	/** Touches on the bar, a tap or a drag. */
	drags: number;
	/** Holds that stopped the film. */
	holds: number;
	/** Presses of the button that stops it (phase1687). */
	pauses: number;
}

const NONE: FilmSkim = { turns: 0, backs: 0, drags: 0, holds: 0, pauses: 0 };

const counts = new Map<string, FilmSkim>();
/** The furthest a turn or the bar took each film, 0..1. */
const furthest = new Map<string, number>();

export function noteSkim(filmId: string, what: keyof FilmSkim): void {
	const now = counts.get(filmId) ?? NONE;
	counts.set(filmId, { ...now, [what]: now[what] + 1 });
}

/** A stopped film is not heard from: where a turn took it is said here. */
export function noteReached(filmId: string, at: number): void {
	furthest.set(filmId, Math.max(furthest.get(filmId) ?? 0, Math.min(at, 1)));
}

/** The furthest place noted, 0..1, and it is forgotten. */
export function takeReached(filmId: string): number {
	const at = furthest.get(filmId) ?? 0;
	furthest.delete(filmId);
	return at;
}

/** The film's counts, and they are forgotten. Only what happened: no zeros. */
export function takeSkim(filmId: string): Partial<FilmSkim> {
	const now = counts.get(filmId);
	counts.delete(filmId);
	if (!now) return {};
	return Object.fromEntries(
		Object.entries(now).filter(([, n]) => n > 0),
	) as Partial<FilmSkim>;
}
