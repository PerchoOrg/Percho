/**
 * The cards of places with no film (phase1554): which photograph each is asked
 * to go on to, and which places a tour has been asked for. Taps on a card
 * reach the FEED (`lib/gesture/tap-slot.ts`); this is how its answer reaches
 * the card, and how "Asked ✓" is the same on a place's card and on its Explore
 * page. Not persisted.
 */
import { create } from "zustand";

interface TourCardsState {
	/** Bumped per card on a tap: on to its next photograph. */
	next: Record<string, number>;
	/** By the place's page (`/community/<slug>`). */
	asked: Record<string, true>;
	goOn: (cardId: string) => void;
	setAsked: (path: string) => void;
}

export const useTourCardsStore = create<TourCardsState>()((set) => ({
	next: {},
	asked: {},
	goOn: (cardId) =>
		set((s) => ({
			next: { ...s.next, [cardId]: (s.next[cardId] ?? 0) + 1 },
		})),
	setAsked: (path) => set((s) => ({ asked: { ...s.asked, [path]: true } })),
}));
