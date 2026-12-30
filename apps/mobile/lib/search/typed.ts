/**
 * What a typed search finds among the communities already on the phone
 * (phase748): the filmed ones, by their name or their city, before the
 * server has answered — and when it cannot. On 2026-12-07 "suwanee Green"
 * found nothing on the owner's phone because the server did not answer;
 * Suwanee Green was in the pool all along.
 *
 * A name that starts with the words comes first, then a name that has them
 * further on, then the places in a city that does, and last a name that only
 * has the letters inside a word: "milton" is Milton's communities before it is
 * Hamilton Mill (phase1500). Case, spaces and punctuation do
 * not count: "st ives" finds "St. Ives Country Club".
 *
 * Pure: the caller hands over the places.
 */

/** Lower-case letters and digits, words one space apart. */
export function fold(text: string): string {
	return text
		.toLowerCase()
		.replace(/['’]/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim();
}

/** Whether the words begin a word of the text: "mill" does in "Hamilton Mill", "milton" does not. */
export function beginsWord(text: string, query: string): boolean {
	return ` ${fold(text)}`.includes(` ${fold(query)}`);
}

/** Shorter than this, a query matches too much to be a search. */
const MIN_LEN = 2;

export function matchPlaces<P extends { city: string }>(
	places: readonly P[],
	query: string,
	nameOf: (place: P) => string,
): P[] {
	const q = fold(query);
	if (q.length < MIN_LEN) return [];
	const rank = (p: P) => {
		const name = fold(nameOf(p));
		if (name.startsWith(q)) return 0;
		if (beginsWord(name, q)) return 1;
		if (fold(p.city).includes(q)) return 2;
		return name.includes(q) ? 3 : 4;
	};
	return places
		.map((p, i) => ({ p, i, r: rank(p) }))
		.filter((x) => x.r < 4)
		.sort((a, b) => a.r - b.r || a.i - b.i)
		.map((x) => x.p);
}
