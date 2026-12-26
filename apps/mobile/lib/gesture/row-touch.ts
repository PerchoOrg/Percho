/**
 * A row that scrolls sideways inside a page that may stand on a feed card
 * (phase1326). On the card a sideways drag turns the page, so the row says
 * when a finger is on it and the deck lets that touch go. On a page of its
 * own there is no deck to tell, and the row's props are none.
 *
 *     <ScrollView horizontal {...useRowTouch()} />
 */
import { createContext, useContext, useMemo } from "react";

/** Set by the card's page (`components/cards/CardPage.tsx`). */
export const RowTouchContext = createContext<((on: boolean) => void) | null>(
	null,
);

export function useRowTouch() {
	const set = useContext(RowTouchContext);
	return useMemo(
		() =>
			set === null
				? {}
				: {
						onTouchStart: () => set(true),
						onTouchEnd: () => set(false),
						onTouchCancel: () => set(false),
					},
		[set],
	);
}
