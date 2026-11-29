/**
 * The film in front loads alone until it is under way (phase468).
 *
 * A card behind the one in front loads its film while it waits, so a swipe
 * lands on a film that is already buffered. The first card of a deck has no
 * such head start: it is asked to play the moment it mounts, and the card
 * after it mounts — and starts downloading — in the same instant. Owner,
 * 2026-11-29: 「feed里第一个视频声音总是卡顿」, and on 2026-11-26 the same of a
 * place's first card (「声音颤抖」).
 *
 * So a film that comes to the front unbuffered says so here, and the cards
 * around it leave the network to it until it has played for a moment
 * (`CardVideo`).
 *
 * Pure: no react, no react-native.
 */

let starting: object | null = null;
const listeners = new Set<() => void>();

function set(next: object | null): void {
	if (starting === next) return;
	starting = next;
	for (const listener of listeners) listener();
}

export const frontFilm = {
	/** `player` came to the front with nothing buffered. */
	start(player: object): void {
		set(player);
	},
	/** `player` is under way, or is no longer in front. */
	settle(player: object): void {
		if (starting === player) set(null);
	},
	/** Whether the film in front is still getting under way. */
	starting: (): boolean => starting !== null,
	/** `useSyncExternalStore`-shaped: returns the unsubscribe. */
	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	},
};
