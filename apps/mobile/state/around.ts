/**
 * The page after a community's film (phase663): which side each card shows,
 * and a "watch again" request. Taps on a card reach the FEED, which owns the
 * deck's tap gesture (`lib/gesture/tap-slot.ts`); this is how the feed's
 * answer reaches the card that was tapped. Not persisted.
 */
import { create } from "zustand";

export type AroundMode = "photos" | "map";

interface AroundState {
	mode: Record<string, AroundMode>;
	/** Bumped per card on "watch again"; the card restarts its film on a change. */
	replay: Record<string, number>;
	/** The place picked from a photo, per card — the map centres on it (phase676). */
	selected: Record<string, string | null>;
	setMode: (cardId: string, mode: AroundMode) => void;
	watchAgain: (cardId: string) => void;
	/** A photo was tapped: the map side, on that place. */
	pick: (cardId: string, placeId: string) => void;
}

export const useAroundStore = create<AroundState>()((set) => ({
	mode: {},
	replay: {},
	selected: {},
	setMode: (cardId, mode) =>
		set((s) => ({ mode: { ...s.mode, [cardId]: mode } })),
	watchAgain: (cardId) =>
		set((s) => ({
			mode: { ...s.mode, [cardId]: "photos" },
			replay: { ...s.replay, [cardId]: (s.replay[cardId] ?? 0) + 1 },
			selected: { ...s.selected, [cardId]: null },
		})),
	pick: (cardId, placeId) =>
		set((s) => ({
			mode: { ...s.mode, [cardId]: "map" },
			selected: { ...s.selected, [cardId]: placeId },
		})),
}));
