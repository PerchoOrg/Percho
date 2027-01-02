/**
 * `usePickPlaces` — what an agent chooses communities from, in Send picks and
 * in a conversation (phase1653): every filmed community, as the tile a list
 * keeps and as what Filters ask of it, the filmed cities, and the homes for
 * sale. All of it is what Search has already read (`pickTiles`), so the page
 * opens with its places on it, and the phone finds among them by Search's own
 * rule and asks the server nothing as the conditions change.
 */
import { whereHas } from "@percho/shared/finder";
import { type LiveHomes, withParts } from "@percho/shared/finder-homes";
import { useMemo } from "react";
import type { PickTile } from "../lib/agent/api";
import { pickTiles } from "../lib/agent/pick-tiles";
import { firstThose, hasHomes } from "../lib/feed/for-sale";
import {
	type NamedPlace,
	type WherePlaces,
	namedPlaces,
	wherePlaces,
} from "../lib/search/where-places";
import { useFunnelStore } from "../state/funnel";
import { loadLiveHomes } from "../state/live-homes";
import { useFeedPool } from "./use-feed-pool";
import { useLiveHomes } from "./use-live-homes";

const NO_MORE = { cities: [], areas: [] };

export interface PickPlaces {
	/** Every one with a film, by its id; null until the pool is in. */
	tiles: ReadonlyMap<string, PickTile> | null;
	/** The filmed cities, then the communities, as Filters read them. */
	places: readonly NamedPlace[];
	/** What the box names beside those communities. */
	offers: WherePlaces;
	homes: LiveHomes | null;
	/** The homes, or the communities, did not load. */
	failed: boolean;
	retry: () => void;
	/** The pool they were made from, for a screen that reads more of it. */
	feed: ReturnType<typeof useFeedPool>;
}

/** `cities`: whether a city's own film can be picked. */
export function usePickPlaces({ cities }: { cities: boolean }): PickPlaces {
	const stage = useFunnelStore((s) => s.stage);
	const feed = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});
	const { pool, offline } = feed;
	const { homes, failed } = useLiveHomes();
	const none = pool.communities.length === 0;
	const tiles = useMemo(
		() => (none ? null : new Map(pickTiles(pool).map((t) => [t.id, t]))),
		[pool, none],
	);

	const found = useMemo(() => {
		// Those with a home for sale first, and in each part the most homes sold.
		const communities = namedPlaces(
			firstThose(pool.communities, hasHomes),
			pool.areas,
		);
		const offers = wherePlaces(pool, NO_MORE);
		return {
			places: withParts<NamedPlace>([
				...(cities ? offers.cities.filter((c) => tiles?.has(c.id)) : []),
				...communities,
			]),
			offers: {
				cities: cities ? offers.cities : [],
				// A metro area is no pick: it is offered for the communities in it.
				areas: offers.areas.filter((a) =>
					communities.some((c) => whereHas(c, a.key)),
				),
			},
		};
	}, [pool, tiles, cities]);

	return {
		tiles,
		...found,
		homes,
		failed: failed || (offline && none),
		retry: () => {
			if (none) feed.retry();
			void loadLiveHomes();
		},
		feed,
	};
}
