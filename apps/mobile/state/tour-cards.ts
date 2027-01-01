/**
 * The places with no film a tour has been asked for (phase1554). Taps on a card
 * reach the FEED (`lib/gesture/tap-slot.ts`); this is how its answer reaches
 * the card, and how "Asked ✓" is the same on a place's card and on its Explore
 * page. Not persisted.
 */
import { create } from "zustand";

interface TourCardsState {
	/** By the place's page (`/community/<slug>`). */
	asked: Record<string, true>;
	setAsked: (path: string) => void;
}

export const useTourCardsStore = create<TourCardsState>()((set) => ({
	asked: {},
	setAsked: (path) => set((s) => ({ asked: { ...s.asked, [path]: true } })),
}));
