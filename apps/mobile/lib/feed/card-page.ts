/**
 * Which place's page a feed card opens onto inside itself (phase1326): a
 * community's, and a city's with a film. A home keeps its own page and a
 * question has none; a city drawn without a film (`AreaFace`) opens its page
 * the old way.
 */
import type { FeedCardV3 } from "./card-types";
import { cityFilmCard } from "./city-film-card";

export interface CardPlace {
	kind: "community" | "city";
	slug: string;
	name: string;
}

/**
 * The in-card page is set aside (owner, 2026-12-29: 「把拉出的那个新版本放到一边
 * 展示统一都是单独页面」). Off, no card has a page inside it: every place opens
 * the same way, as its own page — `/community/<slug>`, `/city/<slug>`,
 * `/area/<slug>` — nothing draws, arms or teaches the drawer, and a swipe up
 * does nothing, as before phase1326. The drawer's code (`use-card-drawer.ts`,
 * `CardPage.tsx`, `lib/gesture/drawer.ts`) is kept, so that turning this on
 * brings it back whole.
 *
 * Typed `boolean`, not `false`: what reads it is both branches of live code.
 */
export const PAGE_IN_CARD: boolean = false;

export function cardPlace(
	card: FeedCardV3 | undefined,
	inCard = PAGE_IN_CARD,
): CardPlace | null {
	if (!inCard) return null;
	if (card?.kind === "community") {
		return { kind: "community", slug: card.slug, name: card.name };
	}
	if (card?.kind === "area" && card.unit.citySlug) {
		const film = cityFilmCard(card);
		if (film) {
			return { kind: "city", slug: card.unit.citySlug, name: film.name };
		}
	}
	return null;
}
