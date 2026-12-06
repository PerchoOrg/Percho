/**
 * The page after a community's film (phase663): which side each card shows,
 * and a "watch again" request. Taps on a card reach the FEED, which owns the
 * deck's tap gesture (`lib/gesture/tap-slot.ts`); this is how the feed's
 * answer reaches the card that was tapped. Not persisted.
 */
import { create } from "zustand";
import type { AroundLevel } from "../lib/community/around";

export type AroundMode = "photos" | "map" | "resources";

interface AroundState {
	mode: Record<string, AroundMode>;
	/** A city card's map: the region round it, or the city itself (phase714). */
	level: Record<string, AroundLevel>;
	/** Bumped per card on "watch again"; the card restarts its film on a change. */
	replay: Record<string, number>;
	setMode: (cardId: string, mode: AroundMode) => void;
	setLevel: (cardId: string, level: AroundLevel) => void;
	watchAgain: (cardId: string) => void;
}

export const useAroundStore = create<AroundState>()((set) => ({
	mode: {},
	level: {},
	replay: {},
	setMode: (cardId, mode) =>
		set((s) => ({ mode: { ...s.mode, [cardId]: mode } })),
	setLevel: (cardId, level) =>
		set((s) => ({ level: { ...s.level, [cardId]: level } })),
	watchAgain: (cardId) =>
		set((s) => ({
			mode: { ...s.mode, [cardId]: "photos" },
			replay: { ...s.replay, [cardId]: (s.replay[cardId] ?? 0) + 1 },
		})),
}));
