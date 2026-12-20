/**
 * Saves whose heart came off while the Saved tab is open (phase1083; owner,
 * 2026-12-20: 「全部按照推荐的做」, on `/demos/app-subtraction-v1` — a save is
 * taken off on its own tile, not through Compare → pick → Remove).
 *
 * The tile does not leave from under the finger: it stays where it was,
 * faded, and a second tap on its heart puts the save back — as the You tab's
 * "places you liked" list kept an un-liked row until it closed. The tab lets
 * them go when it is left, so they are gone the next time it is opened.
 *
 * The saved store drops an id the moment its heart comes off, and puts one
 * saved again at the front; what the tab kept for it goes with the id. So a
 * lifted save is held here as it was drawn, with where it stood.
 *
 * PURE: no react / zustand / expo imports.
 */

/** A save as it was drawn when its heart came off, and its place in the list. */
export interface Lifted<T> {
	entry: T;
	at: number;
}

/**
 * The list the tab draws: what is saved, with every lifted save back where it
 * stood — whether its heart is still off or has been put back on.
 */
export function withLifted<T extends { id: string }>(
	entries: readonly T[],
	lifted: readonly Lifted<T>[],
): T[] {
	if (lifted.length === 0) return [...entries];
	const held = new Set(lifted.map((l) => l.entry.id));
	const out = entries.filter((e) => !held.has(e.id));
	// Lowest place first, so each lands among the ones before it as it stood.
	for (const l of [...lifted].sort((a, b) => a.at - b.at)) {
		out.splice(Math.min(l.at, out.length), 0, l.entry);
	}
	return out;
}

/** A save's heart came off: held from now, unless it already is. */
export function lift<T extends { id: string }>(
	lifted: readonly Lifted<T>[],
	shown: readonly T[],
	id: string,
): readonly Lifted<T>[] {
	if (lifted.some((l) => l.entry.id === id)) return lifted;
	const at = shown.findIndex((e) => e.id === id);
	const entry = shown[at];
	return entry ? [...lifted, { entry, at }] : lifted;
}
