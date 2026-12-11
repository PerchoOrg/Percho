/**
 * Every Community Picks list an agent has made (phase890) — the Agent tab's
 * See all. New homes waiting first, then the latest; closed lists last.
 */
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import { PICKS } from "../../../lib/agent/words";
import { useAgentStore } from "../../../state/agent";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function AllPicksScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	// Opened from the Agent tab's "more", on the filter chosen there (phase924).
	const asked = useLocalSearchParams<{ filter?: string }>().filter;
	const [filter, setFilter] = useState<ListFilter>(
		asked === "active" || asked === "draft" || asked === "closed"
			? asked
			: "all",
	);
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
				title={PICKS.one}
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
					{PICKS.one}
				</PageTitle>
				<View style={styles.gap} />
				{/* Each list is its own card (phase900); closed ones come last, faded;
				    a filter by state above them (phase902). */}
				<PicksFilter picks={ordered} value={filter} onChange={setFilter} />
				{picksIn(ordered, filter).map((p) => (
					<PickRow key={p.id} pick={p} />
				))}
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
