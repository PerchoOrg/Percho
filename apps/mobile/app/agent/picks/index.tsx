/**
 * Every client of the agent's (phase1137) — the Agent tab's "N more". The
 * filter by state (phase902) is over their Community Picks lists: with one
 * chosen the page shows those lists, new homes waiting first, then the latest.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ClientList } from "../../../components/agent/ClientList";
import { PickRow } from "../../../components/agent/PickRow";
import {
	type ListFilter,
	PicksFilter,
} from "../../../components/agent/PicksFilter";
import { PageBar, PageTitle } from "../../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../../hooks/use-page-collapse";
import { picksIn, picksInOrder } from "../../../lib/agent/picks";
import { CLIENTS, PICKS } from "../../../lib/agent/words";
import { useAgentStore } from "../../../state/agent";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function ClientsScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const clients = useAgentStore((s) => s.clients);
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	const [filter, setFilter] = useState<ListFilter>("all");
	const ordered = picksInOrder(picks);
	useFocusEffect(
		useCallback(() => {
			void loadPicks();
		}, [loadPicks]),
	);
	return (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={CLIENTS}
				collapsed={collapsed}
				right={
					<Pressable
						onPress={() => router.push("/agent/picks/new")}
						hitSlop={10}
						accessibilityRole="button"
						accessibilityLabel={PICKS.create}
					>
						<Text style={styles.plus}>＋</Text>
					</Pressable>
				}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{CLIENTS}
				</PageTitle>
				<View style={styles.gap} />
				<PicksFilter picks={ordered} value={filter} onChange={setFilter} />
				{filter !== "all" ? (
					// Each list is its own card (phase900).
					picksIn(ordered, filter).map((p) => <PickRow key={p.id} pick={p} />)
				) : clients.length > 0 ? (
					<ClientList clients={clients} picks={picks} />
				) : null}
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	plus: { ...textStyles.headline, color: colors.accent, fontSize: 24 },
	body: { paddingHorizontal: 20 },
	/** Under the large title, before the filter. */
	gap: { height: 14 },
});
