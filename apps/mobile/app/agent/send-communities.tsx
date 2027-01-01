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
import { type FinderFilters, NO_FILTERS } from "@percho/shared/finder";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { KeptMap } from "../../components/agent/picks/PicksMap";
import { Foot } from "../../components/agent/picks/flow-ui";
import { StepCommunities, Tray } from "../../components/agent/picks/steps";
import { PageBar } from "../../components/page-bar/PageBar";
import { usePickPlaces } from "../../hooks/use-pick-places";
import type { PickTile } from "../../lib/agent/api";
import { sendMessage } from "../../lib/messages/api";
import { makeUuid } from "../../lib/uuid";
import { colors } from "../../theme/tokens";

export default function SendCommunitiesScreen() {
	const { agentId } = useLocalSearchParams<{ agentId: string }>();
	const insets = useSafeAreaInsets();
	const [filters, setFilters] = useState<FinderFilters>(NO_FILTERS);
	const [face, setFace] = useState<"list" | "map">("list");
	const keptMap = useRef<KeptMap | null>(null);
	// A city's film is not a card a message carries.
	const from = usePickPlaces({ cities: false });
	const [ticked, setTicked] = useState<PickTile[]>([]);
	const [busy, setBusy] = useState(false);
	/** A community's message keeps its id: sent again after a failure, it is the same one. */
	const messageIds = useRef(new Map<string, string>());

	const toggle = (id: string) =>
		setTicked((now) => {
			if (now.some((t) => t.id === id)) return now.filter((t) => t.id !== id);
			const tile = from.tiles?.get(id);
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
				from={from}
				filters={filters}
				onFilters={(patch) => setFilters((now) => ({ ...now, ...patch }))}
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
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
});
