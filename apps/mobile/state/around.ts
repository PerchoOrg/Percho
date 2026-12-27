/**
 * The page after a community's film (phase663): which side each card shows,
 * and a "watch again" request. Taps on a card reach the FEED, which owns the
 * deck's tap gesture (`lib/gesture/tap-slot.ts`); this is how the feed's
 * answer reaches the card that was tapped. Not persisted.
 */
import { create } from "zustand";
import type { Around, AroundLevel } from "../lib/community/around";

export type AroundMode = "photos" | "map";

interface AroundState {
	mode: Record<string, AroundMode>;
	/** A city card's map: the city itself, or the metro round it (phase717). */
	level: Record<string, AroundLevel>;
	/** Bumped per card on "watch again"; the card restarts its film on a change. */
	replay: Record<string, number>;
	/**
	 * What each card has read, for the feed to open a tapped place from
	 * (phase1341). Read again at the tap it was a wait: the cache keeps an
	 * answer a minute, and a film is longer.
	 */
	read: Record<string, Around>;
	setMode: (cardId: string, mode: AroundMode) => void;
	setLevel: (cardId: string, level: AroundLevel) => void;
	watchAgain: (cardId: string) => void;
	setRead: (cardId: string, around: Around) => void;
}

export const useAroundStore = create<AroundState>()((set) => ({
	mode: {},
	level: {},
	replay: {},
	read: {},
	setMode: (cardId, mode) =>
		set((s) => ({ mode: { ...s.mode, [cardId]: mode } })),
	setLevel: (cardId, level) =>
		set((s) => ({ level: { ...s.level, [cardId]: level } })),
	setRead: (cardId, around) =>
		set((s) => ({ read: { ...s.read, [cardId]: around } })),
	watchAgain: (cardId) =>
		set((s) => ({
			mode: { ...s.mode, [cardId]: "photos" },
			replay: { ...s.replay, [cardId]: (s.replay[cardId] ?? 0) + 1 },
		})),
}));
