/**
 * What can be done about a place with no film, from its card and from its
 * Explore page (phase1554; owner, 2026-12-30: 「button可以说 ask us to make a
 * video tour / make it yourself 之类的」): the two answers Search gives for a
 * place it has nothing of (`components/search/TourActions.tsx`), sent the same
 * way. Both ask a signed-out person to sign in first.
 */
import { router } from "expo-router";
import { useAuthStore } from "../../state/auth";
import { useTourCardsStore } from "../../state/tour-cards";
import type { FeedCardV3 } from "../feed/card-types";
import { haptics } from "../haptics";
import { Alert } from "../lang/alert";
import { requestCommunity, takePhotosRoute } from "../search/empty-actions";

export interface TourPlace {
	/** The place's page, by which it is remembered as asked for. */
	path: string;
	name: string;
	/** What is asked for, as it is sent. */
	query: string;
	/** A community's: a city and a metro area are asked for by name, and nobody makes theirs. */
	communityId?: string;
}

export function communityTour(c: {
	id: string;
	slug: string;
	name: string;
}): TourPlace {
	return {
		path: `/community/${c.slug}`,
		name: c.name,
		query: c.name,
		communityId: c.id,
	};
}

export function placeTour(
	kind: "city" | "area",
	p: { slug: string; name: string; state: string },
): TourPlace {
	return {
		path: `/${kind}/${p.slug}`,
		name: p.name,
		query: kind === "area" ? `${p.name} metro area` : `${p.name} ${p.state}`,
	};
}

/** The place a card with no film is of; null for any other card. */
export function cardTour(card: FeedCardV3 | undefined): TourPlace | null {
	if (card?.kind === "community") {
		return card.stills ? communityTour(card) : null;
	}
	if (card?.kind !== "area" || !card.unit.stills) return null;
	const { areaSlug, citySlug, name, state } = card.unit;
	if (areaSlug) return placeTour("area", { slug: areaSlug, name, state });
	return citySlug ? placeTour("city", { slug: citySlug, name, state }) : null;
}

/** On its way to the server: a second tap sends nothing. */
let sending = false;

export async function askForTour(place: TourPlace): Promise<void> {
	if (sending || useTourCardsStore.getState().asked[place.path]) return;
	if (!useAuthStore.getState().session) {
		router.push("/auth");
		return;
	}
	sending = true;
	const ok = await requestCommunity(
		place.query,
		place.communityId ? { communityId: place.communityId } : undefined,
	);
	sending = false;
	if (!ok) {
		Alert.alert("Couldn’t send the request", "Please try again.");
		return;
	}
	haptics.press();
	useTourCardsStore.getState().setAsked(place.path);
}

export function makeTour(place: TourPlace, agent: boolean): void {
	router.push(
		takePhotosRoute({
			signedIn: !!useAuthStore.getState().session,
			agent,
			q: place.query,
			name: place.name,
			...(place.communityId ? { communityId: place.communityId } : {}),
		}),
	);
}
