/**
 * A tap on a film asks for its next picture, or the one before (phase1685).
 * A tap on a card reaches the FEED, which owns the deck's tap gesture
 * (`lib/gesture/tap-slot.ts`); this is how it reaches the card in front, which
 * holds the film's place. Not persisted.
 */
import { create } from "zustand";
import type { TurnStep } from "../lib/feed/film-turn";

interface FilmTurnState {
	/** The turn asked for and not yet made: a new object each time. */
	asked: { cardId: string; step: TurnStep } | null;
	ask: (cardId: string, step: TurnStep) => void;
	/** The card has made it. */
	made: () => void;
}

export const useFilmTurnStore = create<FilmTurnState>()((set) => ({
	asked: null,
	ask: (cardId, step) => set({ asked: { cardId, step } }),
	made: () => set({ asked: null }),
}));
