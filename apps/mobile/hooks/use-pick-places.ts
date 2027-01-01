/**
 * `usePickPlaces` — what an agent chooses communities from, in Send picks and
 * in a conversation (phase1653): every filmed community, as the tile a list
 * keeps and as what Filters ask of it, the filmed cities, and the homes for
 * sale. The phone finds among them by Search's own rule and asks the server
 * nothing as the conditions change.
 */
import { NO_FILTERS, whereHas } from "@percho/shared/finder";
import { type LiveHomes, withParts } from "@percho/shared/finder-homes";
import { useEffect, useMemo, useState } from "react";
import { type PickTile, previewPicks } from "../lib/agent/api";
import { communityFeatures } from "../lib/feed/place-score";
import {
	type NamedPlace,
	type WherePlaces,
	areaOfUnit,
	wherePlaces,
} from "../lib/search/where-places";
import { useFunnelStore } from "../state/funnel";
import { loadLiveHomes } from "../state/live-homes";
import { useFeedPool } from "./use-feed-pool";
import { useLiveHomes } from "./use-live-homes";

const NO_MORE = { cities: [], areas: [] };

export interface PickPlaces {
	/** Every one with a film, by its id; null until the server has answered. */
	tiles: ReadonlyMap<string, PickTile> | null;
	/** The filmed cities, then the communities, as Filters read them. */
	places: readonly NamedPlace[];
	/** What the box names beside those communities. */
	offers: WherePlaces;
	homes: LiveHomes | null;
	/** The homes, or the communities, did not load. */
	failed: boolean;
	retry: () => void;
}

/** `cities`: whether a city's own film can be picked. */
export function usePickPlaces({ cities }: { cities: boolean }): PickPlaces {
	const stage = useFunnelStore((s) => s.stage);
	const { pool } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});
	const { homes, failed } = useLiveHomes();
	const [tiles, setTiles] = useState<Map<string, PickTile> | null>(null);
	const [missed, setMissed] = useState(false);
	const [tries, setTries] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `tries` asks again
	useEffect(() => {
		let live = true;
		setMissed(false);
		void previewPicks(NO_FILTERS, "all").then((r) => {
			if (!live) return;
			if (!r.ok) return setMissed(true);
			const all = [...(r.data.cities ?? []), ...r.data.places];
			setTiles(new Map(all.map((t) => [t.id, t])));
		});
		return () => {
			live = false;
		};
	}, [tries]);

	const found = useMemo(() => {
		const areaOf = areaOfUnit(pool.areas);
		const byId = new Map(pool.communities.map((c) => [c.id, c]));
		// In the server's order: the most homes sold first.
		const communities = [...(tiles?.keys() ?? [])].flatMap(
			(id): NamedPlace[] => {
				const card = byId.get(id);
				if (!card) return [];
				const area = areaOf(card.geoUnitId);
				return [
					{
						id,
						name: card.name,
						city: card.city,
						...(card.state ? { state: card.state } : {}),
						...(area ? { area } : {}),
						features: communityFeatures(card),
					},
				];
			},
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
		failed: failed || missed,
		retry: () => {
			if (missed) setTries((n) => n + 1);
			void loadLiveHomes();
		},
	};
}
