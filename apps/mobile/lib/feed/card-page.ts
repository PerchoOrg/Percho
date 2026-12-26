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

export function cardPlace(card: FeedCardV3 | undefined): CardPlace | null {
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
