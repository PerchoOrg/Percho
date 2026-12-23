/**
 * Communities sent into a conversation that is not with a client of the
 * agent's — an agent writing to another agent (phase1179; owner, 2026-12-23:
 * 「如果我是agent 身份 那就可以发communities / homes. 不论对方是什么身份」).
 *
 * A list of Community Picks is an agent's to a client, and in that
 * conversation the two stand the other way round; so here each community
 * ticked goes as its own card, in the conversation the agent is in. Choosing is
 * Send picks' second step as it is (`StepCommunities`): the same box, filters,
 * photographs and map, ten at most.
 */
import {
	type FinderFilters,
	NO_FILTERS,
	nearPlaces,
} from "@percho/shared/finder";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { KeptMap } from "../../components/agent/picks/PicksMap";
import { Foot } from "../../components/agent/picks/flow-ui";
import { StepCommunities, Tray } from "../../components/agent/picks/steps";
import { PageBar } from "../../components/page-bar/PageBar";
import { SearchSheet } from "../../components/search/SearchSheet";
import { useFeedPool } from "../../hooks/use-feed-pool";
import { type PickTile, previewPicks } from "../../lib/agent/api";
import { communityFeatures } from "../../lib/feed/place-score";
import { sendMessage } from "../../lib/messages/api";
import { makeUuid } from "../../lib/uuid";
import { useFunnelStore } from "../../state/funnel";
import { colors } from "../../theme/tokens";

export default function SendCommunitiesScreen() {
	const { agentId } = useLocalSearchParams<{ agentId: string }>();
	const insets = useSafeAreaInsets();
	const [filters, setFilters] = useState<FinderFilters>(NO_FILTERS);
	const [filtersOpen, setFiltersOpen] = useState(false);
	const [face, setFace] = useState<"list" | "map">("list");
	const keptMap = useRef<KeptMap | null>(null);
	const [found, setFound] = useState<PickTile[] | null>(null);
	const [finding, setFinding] = useState(false);
	/** Every filmed community, for what comes close to the filters. */
	const [catalogue, setCatalogue] = useState<PickTile[]>([]);
	const [ticked, setTicked] = useState<PickTile[]>([]);
	const [busy, setBusy] = useState(false);
	/** A community's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	// The options the sheet greys, read off the phone's own pool as in Send picks.
	const stage = useFunnelStore((s) => s.stage);
	const { pool } = useFeedPool({
		stage,
		cities: [],
		likedCommunityIds: [],
		enabled: true,
	});
	const places = useMemo(
		() =>
			pool.communities.map((card) => ({
				id: card.id,
				city: card.city,
				features: communityFeatures(card),
				...(card.priceRange ? { priceRange: card.priceRange } : {}),
			})),
		[pool.communities],
	);

	useEffect(() => {
		void previewPicks(NO_FILTERS, "all").then((r) =>
			setCatalogue(r.ok ? r.data.places : []),
		);
	}, []);
	// Ask the server whenever the conditions change; the last answer wins.
	const asked = useRef(0);
	useEffect(() => {
		const n = ++asked.current;
		setFinding(true);
		const timer = setTimeout(() => {
			void previewPicks(filters, "all").then((r) => {
				if (n !== asked.current) return;
				setFinding(false);
				if (r.ok) setFound(r.data.places);
			});
		}, 250);
		return () => clearTimeout(timer);
	}, [filters]);

	const near = useMemo(
		() =>
			found?.length === 0
				? nearPlaces(places, filters).flatMap(
						(p) => catalogue.find((t) => t.id === p.id) ?? [],
					)
				: [],
		[found, places, filters, catalogue],
	);
	const work = filters.commute?.to;

	const toggle = (id: string) =>
		setTicked((now) => {
			if (now.some((t) => t.id === id)) return now.filter((t) => t.id !== id);
			const tile =
				found?.find((t) => t.id === id) ?? catalogue.find((t) => t.id === id);
			return tile ? [...now, tile] : now;
		});

	const send = async () => {
		setBusy(true);
		for (const tile of ticked) {
			const id = messageIds.current.get(tile.id) ?? makeUuid();
			messageIds.current.set(tile.id, id);
			const r = await sendMessage({
				id,
				agentId,
				body: "",
				communityId: tile.id,
			});
			if (!r.ok) {
				setBusy(false);
				Alert.alert("Couldn’t send it", "Please try again.");
				return;
			}
		}
		router.back();
	};

	const n = ticked.length;
	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => (face === "map" ? setFace("list") : router.back())}
				title="Communities"
				collapsed
			/>
			<StepCommunities
				filters={filters}
				onFilters={() => setFiltersOpen(true)}
				onClear={() => setFilters(NO_FILTERS)}
				found={found}
				near={near}
				// A city's film is not a card a message carries.
				cities={[]}
				allCities={[]}
				finding={finding}
				rushOf={(id) =>
					work
						? places.find((p) => p.id === id)?.features.rush?.[work]
						: undefined
				}
				ticked={ticked.map((t) => t.id)}
				chosen={ticked}
				face={face}
				onFace={setFace}
				keptMap={keptMap}
				onToggle={toggle}
				line="Each one goes into the conversation as a card that opens its video tour."
			/>
			<Foot
				label={
					n === 0
						? "Send"
						: `Send ${n} ${n === 1 ? "community" : "communities"}`
				}
				onPress={() => void send()}
				disabled={n === 0}
				busy={busy}
				bottom={insets.bottom}
				{...(n > 0 ? { tray: <Tray chosen={ticked} /> } : {})}
			/>
			<SearchSheet
				sheet={filtersOpen ? "all" : null}
				places={places}
				filters={filters}
				onChange={(patch) => setFilters((now) => ({ ...now, ...patch }))}
				onClose={() => setFiltersOpen(false)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
});
