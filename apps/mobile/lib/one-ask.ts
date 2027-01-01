/**
 * One read at a time for one user (phase1597): whoever asks before it has
 * answered waits for that answer. An agent's phone asked for the same lists
 * two and three times as the app opened, the role gate, the tabs and the
 * screen each for itself.
 *
 * And one read for a while (phase1601): asked again within `freshMs` of a read
 * the server answered, nothing is read. Every change of tab read an agent's
 * four lists again; of 563 such reads in a week, 350 came within thirty
 * seconds of the one before. What may have changed the lists makes every read
 * before it old at once (`readsAreOld`), so nothing waits out the time to be
 * seen.
 *
 * Not for a read after something was changed: that one asks outright.
 */

/** How long an agent's lists and a buyer's messages stay read. */
export const LISTS_FRESH_MS = 30_000;

/** How many times the lists may have changed under us. */
let changes = 0;

/**
 * Something was changed, or may have been — a write of ours was answered, a
 * push arrived, the app came back to the front, an account was cleared. What
 * was read before now is old: the next ask reads, and does not wait for a read
 * already on its way.
 */
export function readsAreOld(): void {
	changes += 1;
}

export function oneAsk(
	/** Resolves true when the server answered: only such a read is fresh. */
	ask: (userId: string) => Promise<boolean>,
	freshMs = 0,
	now: () => number = Date.now,
): (userId: string) => Promise<void> {
	let under: { userId: string; since: number; read: Promise<void> } | null =
		null;
	let good: { userId: string; since: number; at: number } | null = null;
	return (userId) => {
		if (under?.userId === userId && under.since === changes) return under.read;
		if (
			good?.userId === userId &&
			good.since === changes &&
			now() - good.at < freshMs
		) {
			return Promise.resolve();
		}
		const since = changes;
		const mine = {
			userId,
			since,
			read: ask(userId)
				.then((answered) => {
					if (answered) good = { userId, since, at: now() };
				})
				.finally(() => {
					if (under === mine) under = null;
				}),
		};
		under = mine;
		return mine.read;
	};
}
