/**
 * One read at a time for one user (phase1597): whoever asks before it has
 * answered waits for that answer. An agent's phone asked for the same lists
 * two and three times as the app opened, the role gate, the tabs and the
 * screen each for itself.
 *
 * Not for a read after something was changed: the one under way may have been
 * asked before the change.
 */
export function oneAsk(
	ask: (userId: string) => Promise<void>,
): (userId: string) => Promise<void> {
	let under: { userId: string; read: Promise<void> } | null = null;
	return (userId) => {
		if (under?.userId === userId) return under.read;
		const mine = {
			userId,
			read: ask(userId).finally(() => {
				if (under === mine) under = null;
			}),
		};
		under = mine;
		return mine.read;
	};
}
