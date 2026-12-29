/**
 * Whether two or more decks stand over this one (phase1469).
 *
 * A tap on "You may also like" opens a deck, whose card opens a page, which
 * has a "You may also like" of its own: a buyer can go down any number of
 * them, and each deck held three film players. iOS plays no more than about
 * sixteen in one app. A buried deck puts its cards away, and draws them again
 * while a page still covers it. Not the one right under the deck in front: it
 * is seen as that one is swiped back.
 */
import { useEffect, useRef } from "react";
import { create } from "zustand";

const useDecks = create(() => ({ open: 0 }));

export function useBuried(inPlace: boolean): boolean {
	/** This deck's place in the pile, from 1; 0 for the feed tab, not in it. */
	const level = useRef(0);
	useEffect(() => {
		if (!inPlace) return;
		level.current = useDecks.getState().open + 1;
		useDecks.setState({ open: level.current });
		return () => useDecks.setState((s) => ({ open: s.open - 1 }));
	}, [inPlace]);
	return useDecks((s) => level.current > 0 && s.open - level.current >= 2);
}
